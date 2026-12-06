// Sign-in with Google, by going to Google's page and back (a pop-up does not work in an app on the home screen).
// Google comes back to the app's address with the answer after "#", which the router must not see: main.tsx
// takes it out first. The worker then checks it and gives this phone a session (sync/session.ts).

/** The app's OAuth client (public by design; the secret is never used). */
export const GOOGLE_CLIENT_ID = '619549896907-pkfhukulpm5ebrpt55jjbftqodpbcqqk.apps.googleusercontent.com'

const PENDING_KEY = 'googleSignIn'

interface Pending {
  state: string
  nonce: string
}

export type GoogleAnswer = { idToken: string; nonce: string } | { error: string }

const randomText = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The address Google returns to: the app itself (registered in the Google Cloud console). */
export const redirectUri = () => new URL(import.meta.env.BASE_URL, location.origin).href

export function googleSignInUrl(pending: Pending): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'id_token',
    scope: 'openid email',
    nonce: pending.nonce,
    state: pending.state,
    prompt: 'select_account',
  }).toString()
  return url.href
}

export function startGoogleSignIn(): void {
  const pending: Pending = { state: randomText(), nonce: randomText() }
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending))
  location.assign(googleSignInUrl(pending))
}

/** The claims of a token, read without checking it (the worker checks it). */
export function tokenClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(part + '='.repeat((4 - (part.length % 4)) % 4)), (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
  } catch {
    return {}
  }
}

/** Whether the address holds Google's answer ("#state=…&id_token=…" or "#error=…"), not a page of the app. */
export const hasGoogleAnswer = (hash: string) => !hash.startsWith('#/') && /^#(.*&)?(id_token|error)=/.test(hash)

/**
 * Takes Google's answer out of the address and puts the app on Settings, where the result shows.
 * Returns null when the address is an ordinary page of the app.
 */
export function takeGoogleAnswer(): GoogleAnswer | null {
  if (!hasGoogleAnswer(location.hash)) return null
  const params = new URLSearchParams(location.hash.slice(1))
  let pending: Pending | null = null
  try {
    pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as Pending | null
  } catch {
    pending = null
  }
  localStorage.removeItem(PENDING_KEY)
  history.replaceState(null, '', `${location.pathname}${location.search}#/settings`)

  const error = params.get('error')
  if (error) return { error }
  const idToken = params.get('id_token')
  // Only an answer to the sign-in this phone started, for this sign-in.
  if (!pending || params.get('state') !== pending.state) return { error: 'state' }
  if (!idToken || tokenClaims(idToken).nonce !== pending.nonce) return { error: 'nonce' }
  return { idToken, nonce: pending.nonce }
}
