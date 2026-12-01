import type { ModuleId } from '../modules'
import type { NoteArea } from './model'

export interface AreaInfo {
  label: string
  /** Screen of the area's top level. */
  path: string
  /** Screen of one of its folders. */
  folderPath: (id: string) => string
  module: ModuleId
}

// JW sections join here in phase 6.
export const AREAS: Record<NoteArea, AreaInfo> = {
  programming: {
    label: 'Προγραμματισμός',
    path: '/programming',
    folderPath: (id) => `/programming/folder/${id}`,
    module: 'programming',
  },
}

export const areaInfo = (area: NoteArea): AreaInfo => AREAS[area] ?? AREAS.programming

/** Where "back" from a note goes. */
export const notePlace = (area: NoteArea, folderId: string | null) =>
  folderId ? areaInfo(area).folderPath(folderId) : areaInfo(area).path
