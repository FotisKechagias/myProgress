// Adding to a list note: «ψώνια γάλα και αυγά», «πρόσθεσε γάλα στα ψώνια». Pure (no db): the worker uses it too.
import { normalize } from '../siri/words'

interface Node {
  type?: string
  attrs?: Record<string, unknown>
  content?: Node[]
  text?: string
}

/** The same list: "Ψώνια", "ψωνια ". */
export const sameTitle = (a: string, b: string) => normalize(a.trim()) === normalize(b.trim())

/** Whether a note's document has a list to tick off. */
export const hasList = (content: unknown) =>
  !!content && Array.isArray((content as Node).content) && (content as Node).content!.some((b) => b?.type === 'taskList')

const taskItem = (text: string): Node => ({
  type: 'taskItem',
  attrs: { checked: false },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

const itemText = (item: Node): string =>
  (item.content ?? []).flatMap((p) => (p.type === 'paragraph' ? (p.content ?? []).map((t) => t.text ?? '') : [])).join('')

/**
 * The document with the lines on its last list: one already there is ticked off again ("γάλα" bought before, needed
 * again), else it is added at the end. Without a list, a new one at the end. `added` counts both.
 */
export function withLines(content: unknown, lines: string[]): { doc: Node; added: number } {
  const doc: Node = content && typeof content === 'object' && (content as Node).type === 'doc' ? (content as Node) : { type: 'doc' }
  const blocks = [...(doc.content ?? [])]
  let at = -1
  blocks.forEach((b, i) => {
    if (b?.type === 'taskList') at = i
  })
  if (at < 0) {
    blocks.push({ type: 'taskList', content: [] })
    at = blocks.length - 1
  }
  const items = [...(blocks[at].content ?? [])]
  let added = 0
  for (const line of lines) {
    const same = items.findIndex((item) => sameTitle(itemText(item), line))
    if (same >= 0 && items[same].attrs?.checked !== true) continue
    if (same >= 0) items[same] = { ...items[same], attrs: { ...items[same].attrs, checked: false } }
    else items.push(taskItem(line))
    added++
  }
  blocks[at] = { ...blocks[at], content: items }
  return { doc: { ...doc, type: 'doc', content: blocks }, added }
}

/** The document's plain text, a line per paragraph (as the editor keeps it, for search and previews). */
export function docText(content: unknown): string {
  const lines: string[] = []
  const walk = (node: Node) => {
    if (node.type === 'paragraph' || node.type === 'heading') lines.push((node.content ?? []).map((t) => t.text ?? '').join(''))
    else (node.content ?? []).forEach(walk)
  }
  if (content && typeof content === 'object') walk(content as Node)
  return lines.join('\n')
}
