export interface WaterLog {
  id: string
  date: string
  /** 'HH:MM' */
  time: string
  drank: boolean
  createdAt: number
}
