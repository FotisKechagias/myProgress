import type { Rule } from '../../src/push/protocol'

export interface LocalTime {
  year: number
  month: number
  day: number
  /** 0 = Monday … 6 = Sunday */
  weekday: number
  /** Minutes since local midnight. */
  minutes: number
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Wall-clock time in a time zone (handles summer/winter time). */
export function localTime(utcMs: number, timeZone: string): LocalTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcMs))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: WEEKDAYS.indexOf(get('weekday')),
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

const onDay = (weekdays: number[] | undefined, t: LocalTime) => !weekdays || weekdays.includes(t.weekday)

/** Does the rule fire in the minute that starts at `minuteStart`? */
export function ruleFires(rule: Rule, minuteStart: number, t: LocalTime): boolean {
  switch (rule.type) {
    case 'once':
      return Math.floor(rule.at / 60_000) === Math.floor(minuteStart / 60_000)
    case 'daily':
      return t.minutes === toMinutes(rule.time) && onDay(rule.weekdays, t)
    case 'monthly':
      return t.day === rule.day && t.minutes === toMinutes(rule.time)
    case 'interval': {
      const from = toMinutes(rule.from)
      const to = toMinutes(rule.to)
      return t.minutes >= from && t.minutes <= to && (t.minutes - from) % rule.every === 0 && onDay(rule.weekdays, t)
    }
  }
}

/** Rules due in the minute that starts at `minuteStart`, for a device in `timeZone`. */
export function dueRules(rules: Rule[], minuteStart: number, timeZone: string): Rule[] {
  const t = localTime(minuteStart, timeZone)
  return rules.filter((r) => !(r.pausedUntil && minuteStart < r.pausedUntil) && ruleFires(r, minuteStart, t))
}
/** The moment a wall-clock time is in a time zone: 'YYYY-MM-DD' and minutes since its midnight. */
export function zonedToUtc(date: string, minutes: number, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const wall = Date.UTC(y, m - 1, d) + minutes * 60_000
  let utc = wall
  // Twice: once for the offset, once more if summer time starts or ends in between.
  for (let k = 0; k < 2; k++) {
    const t = localTime(utc, timeZone)
    utc += wall - (Date.UTC(t.year, t.month - 1, t.day) + t.minutes * 60_000)
  }
  return utc
}
