// When water reminders hold back. Pure, so the worker holds them back the same way after a glass said to Siri.

/** After a «yes», reminders stay quiet for half the interval (at least 30'). */
export const quietAfterYes = (every: number) => Math.max(30, Math.round(every / 2))
