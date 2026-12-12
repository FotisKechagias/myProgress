import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PUSH_SYNC_KEY, SYNC_SESSION_KEY, db, getMeta, setMeta } from '../db'
import { upload } from './sync'

const subscription = {
  endpoint: 'https://web.push.apple.com/x',
  toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } }),
} as unknown as PushSubscription

let sent: { headers: Record<string, string>; body: string }[]

beforeEach(async () => {
  await db.meta.clear()
  sent = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: { headers: Record<string, string>; body: string }) => {
      sent.push(init)
      return new Response('{}', { status: 200 })
    }),
  )
})

afterEach(() => vi.unstubAllGlobals())

it('sends the sync session with the schedule, so what Siri writes can ring on this phone', async () => {
  await upload({ id: 'phone', secret: 's'.repeat(43) }, subscription)
  expect(sent[0].headers).not.toHaveProperty('Authorization')
  const signedOut = (await getMeta<{ hash: string }>(PUSH_SYNC_KEY))?.hash

  await setMeta(SYNC_SESSION_KEY, { token: 't'.repeat(43), email: '', signedInAt: 0 })
  await upload({ id: 'phone', secret: 's'.repeat(43) }, subscription)
  expect(sent[1].headers).toMatchObject({ Authorization: `Bearer ${'t'.repeat(43)}` })
  // Signing in changes what the server should have, so it is sent again.
  expect((await getMeta<{ hash: string }>(PUSH_SYNC_KEY))?.hash).not.toBe(signedOut)
})
