// Sections the user hid: gone from Εφαρμογές and the home page, with everything in them kept.
import { getMeta, setMeta } from '../db'
import type { ModuleId } from '../modules'

const HIDDEN_KEY = 'hiddenModules'

/** The calendar is a tab of its own, so it is always there. */
export const canHide = (id: ModuleId) => id !== 'calendar'

export async function getHiddenModules(): Promise<ModuleId[]> {
  return (await getMeta<ModuleId[]>(HIDDEN_KEY)) ?? []
}

export async function setModuleHidden(id: ModuleId, hidden: boolean): Promise<void> {
  const list = (await getHiddenModules()).filter((m) => m !== id)
  await setMeta(HIDDEN_KEY, hidden ? [...list, id] : list)
}
