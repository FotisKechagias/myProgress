import type { ArtName } from '../components/artNames'
import type { IconName } from '../components/iconNames'
import type { ModuleId } from '../modules'
import type { NoteArea } from './model'

export interface AreaInfo {
  label: string
  /** Screen of the area's top level. */
  path: string
  /** Screen of one of its folders. */
  folderPath: (id: string) => string
  module: ModuleId
  icon: IconName
  art: ArtName
}

const jwArea = (section: string, label: string, icon: IconName, art: ArtName): AreaInfo => ({
  label,
  path: `/jw/${section}`,
  folderPath: (id) => `/jw/${section}/folder/${id}`,
  module: 'jw',
  icon,
  art,
})

export const AREAS: Record<NoteArea, AreaInfo> = {
  programming: {
    label: 'Προγραμματισμός',
    path: '/programming',
    folderPath: (id) => `/programming/folder/${id}`,
    module: 'programming',
    icon: 'code',
    art: 'laptop',
  },
  notebook: {
    label: 'Σημειωματάριο',
    path: '/notebook',
    folderPath: (id) => `/notebook/folder/${id}`,
    module: 'notes',
    icon: 'notebook',
    art: 'notebook',
  },
  'jw-starts': jwArea('starts', 'Ξεκινήματα', 'note', 'sparkles'),
  'jw-study': jwArea('study', 'Προσωπική μελέτη', 'book', 'books'),
  'jw-talks': jwArea('talks', 'Δημόσιες ομιλίες', 'mic', 'memo'),
}

/** The JW note areas, by the section name used in their address (/jw/<section>). */
export const JW_SECTIONS: { section: string; area: NoteArea }[] = [
  { section: 'starts', area: 'jw-starts' },
  { section: 'study', area: 'jw-study' },
  { section: 'talks', area: 'jw-talks' },
]

export const areaInfo = (area: NoteArea): AreaInfo => AREAS[area] ?? AREAS.programming

/** Where "back" from a note goes. */
export const notePlace = (area: NoteArea, folderId: string | null) =>
  folderId ? areaInfo(area).folderPath(folderId) : areaInfo(area).path
