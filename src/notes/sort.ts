// How notes are listed in a folder: last changed first (the default), or by name. Remembered on the device.
import { useSyncExternalStore } from 'react'
import type { MoreItem } from '../components/MoreMenu'
import { readValue, writeValue } from '../lib/storage'
import { noteTitle, type Note } from './model'

export type NoteSort = 'updated' | 'title'

const KEY = 'noteSort'
const listeners = new Set<() => void>()

export const getNoteSort = (): NoteSort => (readValue(KEY) === 'title' ? 'title' : 'updated')

export function setNoteSort(sort: NoteSort): void {
  writeValue(KEY, sort)
  for (const listener of listeners) listener()
}

export function useNoteSort(): NoteSort {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getNoteSort)
}

/** "Σημείωση 2" before "Σημείωση 10"; case and accents do not matter. */
export function sortNotes(notes: Note[], sort: NoteSort): Note[] {
  if (sort === 'updated') return [...notes].sort((a, b) => b.updatedAt - a.updatedAt)
  return [...notes].sort((a, b) => noteTitle(a).localeCompare(noteTitle(b), 'el', { numeric: true, sensitivity: 'base' }))
}

/** For the page's ⋯ menu: switches to the other order. */
export const sortMenuItem = (sort: NoteSort): MoreItem =>
  sort === 'updated'
    ? { label: 'Ταξινόμηση κατά όνομα', icon: 'sort', onClick: () => setNoteSort('title') }
    : { label: 'Ταξινόμηση κατά αλλαγή', icon: 'clock', onClick: () => setNoteSort('updated') }
