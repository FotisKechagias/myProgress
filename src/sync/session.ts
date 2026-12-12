// This phone's session with the worker, after signing in with Google. Device-only: never in a backup.
import { SYNC_SESSION_KEY, SYNC_STATE_KEY, db, getMeta, setMeta } from '../db'
import { PUSH_SERVER_URL } from '../push/config'
import { revokeSiri } from '../siri/client'
import { forgetKey } from './crypto'

export interface SyncSession {
  /** Sent as "Authorization: Bearer …"; the worker keeps only its hash. */
  token: string
  /** Shown in Settings; the worker does not keep it. */
  email: string
  signedInAt: number
}

export const getSession = () => getMeta<SyncSession>(SYNC_SESSION_KEY)

/** What Google sent back to the app after signing in (sync/google.ts takes it from the address). */
export type GoogleAnswer = { idToken: string; nonce: string } | { error: string }

export type SignInResult = { ok: true; email: string } | { ok: false; error: string }

/** The last sign-in's outcome, for the Settings page (it may open after the answer was handled). */
let last: SignInResult | null = null
const listeners = new Set<(r: SignInResult) => void>()

export function onSignIn(listener: (r: SignInResult) => void): () => void {
  listeners.add(listener)
  if (last) listener(last)
  return () => listeners.delete(listener)
}

function report(result: SignInResult) {
  last = result
  for (const listener of listeners) listener(result)
}

/** Clears the last outcome once it has been shown. */
export const clearSignInResult = () => {
  last = null
}

/** Sends Google's answer to the worker and keeps the session it gives. */
export async function finishGoogleSignIn(answer: GoogleAnswer): Promise<SignInResult> {
  let result: SignInResult
  if ('error' in answer) {
    result = { ok: false, error: answer.error }
  } else {
    try {
      const response = await fetch(`${PUSH_SERVER_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(answer),
      })
      if (response.ok) {
        const { token, email } = (await response.json()) as { token: string; email: string }
        await setMeta(SYNC_SESSION_KEY, { token, email, signedInAt: Date.now() } satisfies SyncSession)
        result = { ok: true, email }
      } else {
        result = { ok: false, error: response.status === 403 ? 'not_allowed' : `server_${response.status}` }
      }
    } catch {
      result = { ok: false, error: 'offline' }
    }
  }
  report(result)
  return result
}

/**
 * Forgets the session and how far the sync came: signing in again (maybe another account) starts over.
 * Siri's shortcuts stop too: they write to the account this phone is no longer signed in to.
 */
async function forget() {
  await db.meta.bulkDelete([SYNC_SESSION_KEY, SYNC_STATE_KEY])
  await revokeSiri()
}

/** The worker no longer knows this session (it expired or was removed): sign in again. */
export async function expireSession(expired: SyncSession): Promise<void> {
  if ((await getSession())?.token !== expired.token) return
  await forget()
  report({ ok: false, error: 'expired' })
}

/** Stops syncing on this phone. Its data stays here, and on the server. */
export async function signOut(): Promise<void> {
  const session = await getSession()
  await forget()
  // A sealed account's key goes too: signing in again asks for the passphrase.
  await forgetKey()
  if (!session) return
  try {
    await fetch(`${PUSH_SERVER_URL}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${session.token}` } })
  } catch {
    // Offline: the session simply expires on the worker.
  }
}

/** What went wrong, in words. */
export function signInErrorText(error: string): string {
  if (error === 'access_denied') return 'Η σύνδεση ακυρώθηκε ή ο λογαριασμός δεν έχει πρόσβαση (πρέπει να είναι στους Test users).'
  if (error === 'not_allowed') return 'Αυτός ο λογαριασμός δεν έχει πρόσβαση.'
  if (error === 'offline') return 'Δεν υπάρχει σύνδεση στο internet. Δοκίμασε ξανά.'
  if (error === 'state' || error === 'nonce') return 'Η σύνδεση δεν ολοκληρώθηκε. Δοκίμασε ξανά.'
  if (error === 'expired') return 'Η σύνδεση έληξε. Συνδέσου ξανά.'
  return `Η σύνδεση απέτυχε (${error}). Δοκίμασε ξανά.`
}
