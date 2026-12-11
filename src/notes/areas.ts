import type { ArtName } from '../components/artNames'
import type { IconName } from '../components/iconNames'
import type { PhotoName } from '../components/photos'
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
  /** The photo at the top of its page. */
  photo: PhotoName
}

const jwArea = (section: string, label: string, icon: IconName, art: ArtName, photo: PhotoName): AreaInfo => ({
  label,
  path: `/jw/${section}`,
  folderPath: (id) => `/jw/${section}/folder/${id}`,
  module: 'jw',
  icon,
  art,
  photo,
})

export const AREAS: Record<NoteArea, AreaInfo> = {
  programming: {
    label: 'Προγραμματισμός',
    path: '/programming',
    folderPath: (id) => `/programming/folder/${id}`,
    module: 'programming',
    icon: 'code',
    art: 'laptop',
    photo: 'programming',
  },
  notebook: {
    label: 'Σημειωματάριο',
    path: '/notebook',
    folderPath: (id) => `/notebook/folder/${id}`,
    module: 'notes',
    icon: 'notebook',
    art: 'notebook',
    photo: 'notebook',
  },
  'jw-starts': jwArea('starts', 'Ξεκινήματα', 'note', 'idea', 'jw-starts'),
  'jw-study': jwArea('study', 'Προσωπική μελέτη', 'book', 'books', 'jw-study'),
  'jw-talks': jwArea('talks', 'Δημόσιες ομιλίες', 'mic', 'mic', 'jw-talks'),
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
