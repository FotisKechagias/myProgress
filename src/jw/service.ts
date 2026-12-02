// Field service minutes, one record per day. Also read by the service worker for the reports.
import { db } from '../db'

export interface ServiceDay {
  /** 'YYYY-MM-DD' (the key) */
  date: string
  minutes: number
  updatedAt: number
}

/** Sets the day's minutes; 0 removes the day. */
export async function setServiceMinutes(date: string, minutes: number): Promise<void> {
  if (minutes <= 0) await db.service.delete(date)
  else await db.service.put({ date, minutes, updatedAt: Date.now() })
}

export async function serviceBetween(from: string, to: string): Promise<ServiceDay[]> {
  return db.service.where('date').between(from, to, true, true).toArray()
}

export const totalMinutes = (list: Pick<ServiceDay, 'minutes'>[]) => list.reduce((sum, d) => sum + d.minutes, 0)

/** 750 → "12,5", 720 → "12" */
export const decimalHours = (minutes: number) =>
  (Math.round((minutes / 60) * 10) / 10).toString().replace('.', ',')
