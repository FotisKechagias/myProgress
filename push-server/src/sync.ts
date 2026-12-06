// Data sync, kept in D1 (migrations/0001_sync.sql). The account is the Google "sub" from the session.
//
// Every change gets the account's next number (seq), so a phone asks for "everything after N".
// The newest change of a row wins: a push older than what is stored is ignored.
// Rows go to SQL as the JSON text they came in, and come back the same way, so the worker
// never parses the data itself (a free worker has 10 ms of CPU per request).
import { MAX_KEY_LENGTH, MAX_PUSH_BYTES, MAX_PUSH_ITEMS, SYNCED_TABLES, type PushResponse } from '../../src/sync/protocol'

/** A page of a pull: at most this many rows, and about this much data. */
export const PAGE_ITEMS = 500
export const PAGE_BYTES = 1_500_000

export class SyncError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const TABLES = SYNCED_TABLES.map((t) => `'${t}'`).join(', ')

// ?1 = account, ?2 = the pushed JSON array, ?3 = how many rows it has (counted by the phone, so the
// array goes to D1 once: more rows than that are left out). Rows that are not well formed are left
// out too (anything but an object reads as '{}' first, so no JSON function sees a bare string).
const UPSERT = `WITH pushed AS (
  SELECT key, CASE WHEN type = 'object' THEN value ELSE '{}' END AS v
  FROM json_each(?2)
  WHERE json_type(?2) = 'array' AND key < ?3
)
INSERT INTO items (account, tbl, id, data, updated, seq, size)
SELECT ?1, json_extract(v, '$.t'), json_extract(v, '$.k'), json_extract(v, '$.d'), json_extract(v, '$.u'),
  (SELECT seq FROM accounts WHERE account = ?1) - ?3 + key + 1,
  coalesce(length(json_extract(v, '$.d')), 0)
FROM pushed
WHERE json_extract(v, '$.t') IN (${TABLES})
  AND json_type(v, '$.k') = 'text'
  AND length(json_extract(v, '$.k')) BETWEEN 1 AND ${MAX_KEY_LENGTH}
  AND json_type(v, '$.u') = 'integer'
  AND json_extract(v, '$.u') >= 0
  AND json_type(v, '$.d') IN ('object', 'null')
ON CONFLICT (account, tbl, id) DO UPDATE
  SET data = excluded.data, updated = excluded.updated, seq = excluded.seq, size = excluded.size
  WHERE excluded.updated > items.updated`

/** Stores the pushed rows (`count` of them), in one transaction. */
export async function pushItems(db: D1Database, account: string, body: ArrayBuffer, count: number): Promise<PushResponse> {
  if (body.byteLength > MAX_PUSH_BYTES) throw new SyncError(413, 'too large')
  if (!Number.isSafeInteger(count) || count < 0 || count > MAX_PUSH_ITEMS) throw new SyncError(400, 'invalid count')
  const text = new TextDecoder().decode(body)
  let results: D1Result<{ seq: number }>[]
  try {
    results = await db.batch<{ seq: number }>([
      db.prepare('INSERT INTO accounts (account) VALUES (?1) ON CONFLICT (account) DO NOTHING').bind(account),
      db.prepare('UPDATE accounts SET seq = seq + ?2 WHERE account = ?1').bind(account, count),
      db.prepare(UPSERT).bind(account, text, count),
      db.prepare('SELECT seq FROM accounts WHERE account = ?1').bind(account),
    ])
  } catch (err) {
    if (/malformed JSON|JSON cannot hold BLOB/i.test(String(err))) throw new SyncError(400, 'invalid JSON')
    throw err
  }
  const { seq } = results[3].results[0]
  return { base: seq - count, seq }
}

interface ItemRow {
  tbl: string
  id: string
  data: string | null
  updated: number
  seq: number
}

/** The changes after `since`, as the JSON text of a PullResponse. */
export async function pullItems(db: D1Database, account: string, since: number): Promise<string> {
  const [counter, sizes] = await db.batch<{ seq: number; size: number }>([
    db.prepare('SELECT seq, 0 AS size FROM accounts WHERE account = ?1').bind(account),
    db
      .prepare('SELECT seq, size FROM items WHERE account = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3')
      .bind(account, since, PAGE_ITEMS + 1),
  ])
  const last = counter.results[0]?.seq ?? 0
  const waiting = sizes.results

  // As many rows as fit in a page, and always at least one (a big note travels alone).
  let count = 0
  let bytes = 0
  while (count < waiting.length && count < PAGE_ITEMS) {
    bytes += waiting[count].size
    if (count > 0 && bytes > PAGE_BYTES) break
    count += 1
  }
  if (count === 0) return JSON.stringify({ items: [], seq: Math.max(last, 0), more: false })

  const upTo = waiting[count - 1].seq
  const more = count < waiting.length
  const { results } = await db
    .prepare('SELECT tbl, id, data, updated, seq FROM items WHERE account = ?1 AND seq > ?2 AND seq <= ?3 ORDER BY seq')
    .bind(account, since, upTo)
    .all<ItemRow>()
  // data is already JSON (SQLite wrote it): put it in as it is.
  const items = results.map(
    (r) => `{"t":${JSON.stringify(r.tbl)},"k":${JSON.stringify(r.id)},"u":${r.updated},"s":${r.seq},"d":${r.data ?? 'null'}}`,
  )
  // With nothing left, the account's counter: changes left out (older than stored) leave gaps in it.
  return `{"items":[${items.join(',')}],"seq":${more ? upTo : Math.max(last, upTo)},"more":${more}}`
}
