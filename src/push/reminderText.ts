// What a calendar reminder says under the event's title. Pure, so the worker says the same for what Siri writes.

/** "Τώρα · 18:00", "Σε 15 λεπτά · 18:00", "Αύριο στις 18:00", "Σήμερα, όλη μέρα". */
export function reminderText(e: { allDay: boolean; time?: string }, reminder: number): string {
  if (e.allDay) return reminder > 0 ? 'Αύριο, όλη μέρα' : 'Σήμερα, όλη μέρα'
  const time = e.time ?? ''
  if (reminder <= 0) return `Τώρα · ${time}`
  if (reminder < 60) return `Σε ${reminder} λεπτά · ${time}`
  if (reminder < 1440) {
    const hours = reminder / 60
    return `Σε ${hours} ${hours === 1 ? 'ώρα' : 'ώρες'} · ${time}`
  }
  return `Αύριο στις ${time}`
}
