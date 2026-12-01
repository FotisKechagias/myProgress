import Dexie, { type EntityTable } from 'dexie'

/** Small key/value store for app settings (e.g. when the last backup was made). */
export interface MetaRow {
  key: string
  value: unknown
}

// Every module adds its tables here in a new db.version(n) as it gets built.
export const db = new Dexie('myProgress') as Dexie & {
  meta: EntityTable<MetaRow, 'key'>
}

db.version(1).stores({
  meta: 'key',
})

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}
