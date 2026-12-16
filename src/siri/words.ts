// The few phrases helpers the sync also needs (sync/inbox.ts): apart, so the app's first load and the service
// worker do not carry all the phrases. phrases.ts uses and re-exports them.

/** Lower case, no accents, σ for ς: "Καφές" → "καφεσ". */
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ς/g, 'σ')

/** At most this many a week (lib/priorities.ts MAX_PRIORITIES; a test keeps them the same). */
export const PRIORITY_MAX = 3

/** The week's list with the new ones added (not twice, at most PRIORITY_MAX), and how many were added. */
export function addPriorities(list: { text: string; done: boolean }[], texts: string[]): { list: { text: string; done: boolean }[]; added: number } {
  const out: { text: string; done: boolean }[] = list.filter((p) => p && typeof p.text === 'string')
  let added = 0
  for (const text of texts) {
    if (out.length >= PRIORITY_MAX) break
    if (out.some((p) => normalize(p.text) === normalize(text))) continue
    out.push({ text, done: false })
    added++
  }
  return { list: out, added }
}
