// Where a note said in a sentence goes: "σημείωση React: …" into that folder, "σημείωση στα ξεκινήματα: …" into
// that section's notes; else the notebook. Pure: the worker places Siri's notes the same way.
import { normalize } from '../siri/words'
import { AREAS } from './areas'
import type { Folder, NoteArea } from './model'

export interface NotePlace {
  area: NoteArea
  folderId: string | null
  /** The title without where it goes: "σημείωση React: τα hooks …" → "Τα hooks …". */
  title: string
  /** Where, as shown: "Προγραμματισμός · React". */
  where: string
}

/** How each section with notes is said ("στον προγραμματισμό", "στις ομιλίες"). */
const AREA_WORDS: Record<NoteArea, string[]> = {
  programming: ['προγραμματισμοσ', 'προγραμματισμο', 'προγραμματισμου'],
  notebook: ['σημειωματαριο'],
  'jw-starts': ['ξεκινηματα', 'ξεκινημα', 'ξεκινηματων'],
  'jw-study': ['προσωπικη μελετη', 'προσωπικη μου μελετη', 'μελετη μου'],
  'jw-talks': ['ομιλια', 'ομιλιεσ', 'ομιλιασ', 'ομιλιων', 'δημοσιεσ ομιλιεσ', 'δημοσια ομιλια'],
}

const plain = (text: string) =>
  normalize(text.replace(/[^\p{L}\p{N}\s]/gu, ' '))
    .split(/\s+/)
    .filter(Boolean)

/**
 * The folder or section said at the start of a note's title: "React: …", "στο React …", "για την ομιλία: …",
 * "στον φάκελο Συνταγές: …", "στο TypeScript ότι …". Without "στο"/"για", only with ":" or "ότι" after the name (a
 * note may begin with a folder's name). Sections of hidden modules are left out; null if none is said.
 */
export function placeOf(title: string, folders: Folder[], hidden: readonly string[] = []): NotePlace | null {
  const words = title.trim().split(/\s+/)
  const norms = words.map((w) => plain(w).join(''))
  let at = /^(στο|στη|στην|στον|στα|στισ|στουσ|για)$/.test(norms[0] ?? '') ? 1 : 0
  if (norms[0] === 'για' && /^(το|τη|την|τον|τα|τισ|τουσ)$/.test(norms[1] ?? '')) at = 2
  if (/^φακελ(ο|οσ|ου)$/.test(norms[at] ?? '')) at++
  const lead = at > 0
  const shown = (area: NoteArea) => AREAS[area] && !hidden.includes(AREAS[area].module)
  const names = [
    ...folders
      .filter((f) => shown(f.area))
      .map((f) => ({ said: plain(f.name), area: f.area, folderId: f.id, where: `${AREAS[f.area].label} · ${f.name}` })),
    ...Object.entries(AREA_WORDS)
      .filter(([area]) => shown(area))
      .flatMap(([area, list]) => list.map((s) => ({ said: s.split(' '), area, folderId: null, where: AREAS[area].label }))),
  ]
    .filter((n) => n.said.length > 0)
    // "Προσωπική μελέτη" before a folder "Προσωπική".
    .sort((a, b) => b.said.length - a.said.length)
  for (const name of names) {
    const n = name.said.length
    if (!name.said.every((w, k) => norms[at + k] === w)) continue
    const end = at + n
    // ":" after the name, or alone after it ("React : …").
    const colon = /:$/.test(words[end - 1]) || words[end] === ':'
    const that = !colon && (norms[end] === 'οτι' || norms[end] === 'πωσ')
    if (!colon && !that && !lead) continue
    const rest = words
      .slice(end + (words[end] === ':' || that ? 1 : 0))
      .join(' ')
      .trim()
    if (!rest) continue
    // "τα hooks …" → "Τα hooks …"; "useEffect …" stays as written.
    const first = rest.split(/\s/)[0]
    const title = /^\p{Ll}+$/u.test(first) ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest
    return { area: name.area, folderId: name.folderId, title, where: name.where }
  }
  return null
}
