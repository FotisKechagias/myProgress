// The export library loads only when a backup is made or read.
const exporter = () => import('dexie-export-import')
import { DEVICE_ONLY_KEYS, dataTables, db, type MetaRow } from '../db'
import { SYNC_ROWS } from '../sync/track'
import { toKey } from './date'

/** This phone's own settings (e.g. its notification identity) never travel in a backup. */
const isDeviceOnly = (table: string, value: unknown) =>
  table === 'meta' && DEVICE_ONLY_KEYS.includes((value as MetaRow).key)
const shareable = (table: string, value: unknown) => !isDeviceOnly(table, value)
/** The sync's notes about this phone's rows are not data: they stay out of backups. */
const skipTables = [SYNC_ROWS]

export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled' | 'needs-tap'

/** Error with a message that can be shown to the user as is. */
export class BackupFileError extends Error {}

export async function createBackupFile(): Promise<File> {
  const { exportDB } = await exporter()
  const blob = await exportDB(db, { filter: shareable, skipTables })
  return new File([blob], `myProgress-backup-${toKey(new Date())}.json`, { type: 'application/json' })
}

/**
 * On the phone, opens the share sheet (Save to Files, iCloud Drive…).
 * On a computer, downloads the file.
 */
export async function deliverBackupFile(file: File): Promise<DeliveryResult> {
  const onTouchDevice = window.matchMedia('(pointer: coarse)').matches
  if (onTouchDevice && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return 'shared'
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'AbortError') return 'cancelled'
      // iOS only allows sharing right after a tap; a slow export can miss that window.
      if (name === 'NotAllowedError') return 'needs-tap'
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'downloaded'
}

// Clearing goes through the sync's tracking like any deletion: with sync on, the restore
// reaches the other devices too (what is not in the backup is deleted there as well).
async function clearAllTables() {
  await db.transaction('rw', dataTables(), async () => {
    await Promise.all(dataTables().map((t) => t.clear()))
  })
}

/** Replaces all data with the backup. If anything fails, the previous data is put back. */
export async function restoreFromFile(file: File): Promise<void> {
  const { exportDB, importInto, peakImportFile } = await exporter()
  const meta = await peakImportFile(file).catch(() => null)
  if (!meta || meta.formatName !== 'dexie' || meta.data?.databaseName !== db.name) {
    throw new BackupFileError('Το αρχείο δεν είναι αντίγραφο ασφαλείας του myProgress.')
  }

  const previous = await exportDB(db, { skipTables })
  const deviceOnly = (await db.meta.bulkGet(DEVICE_ONLY_KEYS)).filter((row): row is MetaRow => !!row)
  try {
    await clearAllTables()
    await importInto(db, file, {
      acceptVersionDiff: true,
      acceptMissingTables: true,
      acceptChangedPrimaryKey: true,
      overwriteValues: true,
      filter: shareable,
      skipTables,
    })
    await db.meta.bulkPut(deviceOnly)
  } catch (err) {
    await clearAllTables()
    await importInto(db, previous, { overwriteValues: true, skipTables })
    throw err
  }
}
