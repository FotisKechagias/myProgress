// Lists the user names and changes: bank accounts, exercises. Kept in meta, with the app's own list as the default.
import { getMeta, setMeta } from '../db'

export interface NamedItem {
  id: string
  label: string
  /** Taken out of the list, but kept because old entries use it (and so their names stay). */
  hidden?: boolean
}

export const visibleItems = <T extends NamedItem>(list: T[]) => list.filter((i) => !i.hidden)

/** "Revolut, Πειραιώς και Μετρητά": the names of a list in a sentence. */
export const joinNames = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} και ${names[names.length - 1]}`

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('el') === b.trim().toLocaleLowerCase('el')

function shown<T extends NamedItem>(item: T): T {
  const copy = { ...item }
  delete copy.hidden
  return copy
}

/** The new list, or why the change can't be made. */
export type ListChange<T> = { list: T[]; error?: undefined } | { error: string; list?: undefined }

/** Adds a name at the end. One that was taken out comes back instead of being added twice. */
export function addItem<T extends NamedItem>(list: T[], label: string, id: string): ListChange<T> {
  const name = label.trim()
  if (!name) return { error: 'Γράψε ένα όνομα.' }
  const same = list.find((i) => sameName(i.label, name))
  if (same && !same.hidden) return { error: `Υπάρχει ήδη «${same.label}».` }
  if (same) return { list: list.map((i) => (i === same ? shown(i) : i)) }
  return { list: [...list, { id, label: name } as T] }
}

export function renameItem<T extends NamedItem>(list: T[], id: string, label: string): ListChange<T> {
  const name = label.trim()
  if (!name) return { error: 'Γράψε ένα όνομα.' }
  const other = list.find((i) => i.id !== id && !i.hidden && sameName(i.label, name))
  if (other) return { error: `Υπάρχει ήδη «${other.label}».` }
  return { list: list.map((i) => (i.id === id ? { ...i, label: name } : i)) }
}

/**
 * Takes a name out of the list: deleted if nothing uses it, otherwise only hidden, so old entries keep their name.
 * The last one can't go.
 */
export function removeItem<T extends NamedItem>(list: T[], id: string, used: boolean, lastError: string): ListChange<T> {
  const item = list.find((i) => i.id === id)
  if (!item) return { list }
  if (!item.hidden && visibleItems(list).length <= 1) return { error: lastError }
  return { list: used ? list.map((i) => (i.id === id ? { ...i, hidden: true } : i)) : list.filter((i) => i.id !== id) }
}

/** Puts a hidden name back in the list. */
export const restoreItem = <T extends NamedItem>(list: T[], id: string): T[] =>
  list.map((i) => (i.id === id ? shown(i) : i))

/** Moves a name one place up (-1) or down (+1) among the visible ones. */
export function moveItem<T extends NamedItem>(list: T[], id: string, step: -1 | 1): T[] {
  const visible = visibleItems(list)
  const from = visible.findIndex((i) => i.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= visible.length) return list
  const a = list.indexOf(visible[from])
  const b = list.indexOf(visible[to])
  const next = [...list]
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}

/** A list kept in meta under `key`; until the user changes it, it is `defaults`. */
export function namedList<T extends NamedItem>(key: string, defaults: T[]) {
  return {
    key,
    defaults,
    get: async (): Promise<T[]> => (await getMeta<T[]>(key)) ?? defaults,
    save: (list: T[]) => setMeta(key, list),
  }
}

/** A new id for something the user added. */
export const newItemId = () => `u-${crypto.randomUUID().slice(0, 8)}`
