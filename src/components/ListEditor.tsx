import { useState } from 'react'
import { addItem, moveItem, newItemId, removeItem, renameItem, restoreItem, visibleItems, type ListChange, type NamedItem } from '../lib/namedList'
import { showToast } from '../lib/toast'
import { Icon } from './Icon'
import NameSheet from './NameSheet'
import SwipeToDelete from './SwipeToDelete'

export interface ListWords {
  /** "Νέος λογαριασμός" */
  add: string
  /** "Χρειάζεται τουλάχιστον ένας λογαριασμός." */
  last: string
  /** Under a name that was taken out but kept: "Οι παλιές κινήσεις του μένουν". */
  hiddenTitle: string
  /** The toast when one is kept hidden: "κρύφτηκε· οι κινήσεις του μένουν". */
  hiddenToast: string
}

interface ListEditorProps<T extends NamedItem> {
  items: T[]
  words: ListWords
  /** A line under the name (e.g. the money in the account). */
  meta?: (item: T) => string | undefined
  /** Whether old entries use it: then it is hidden instead of deleted. */
  isUsed: (id: string) => Promise<boolean>
  onSave: (list: T[]) => Promise<void>
  /** Changes made to an item when it is renamed (e.g. the English name no longer fits). */
  onRename?: (item: T) => T
}

/** Names the user can add, rename, move and take out: tap one to change it, swipe it left to take it out. */
export default function ListEditor<T extends NamedItem>({ items, words, meta, isUsed, onSave, onRename }: ListEditorProps<T>) {
  const [sheet, setSheet] = useState<{ item?: T } | null>(null)
  const visible = visibleItems(items)
  const hidden = items.filter((i) => i.hidden)

  async function apply(change: ListChange<T>, toast?: string) {
    if (change.error !== undefined) {
      showToast(change.error, { glyph: 'warning-circle-fill', color: 'var(--warning)' })
      return false
    }
    const before = items
    await onSave(change.list)
    if (toast) showToast(toast, { label: 'Αναίρεση', run: () => void onSave(before) })
    return true
  }

  async function remove(item: T) {
    const used = await isUsed(item.id)
    setSheet(null)
    await apply(removeItem(items, item.id, used, words.last), used ? `«${item.label}» ${words.hiddenToast}` : `«${item.label}» διαγράφηκε`)
  }

  async function save(name: string) {
    const item = sheet?.item
    let change = item ? renameItem(items, item.id, name) : addItem(items, name, newItemId())
    if (item && onRename && change.list && name !== item.label) change ={ list: change.list.map((i) => (i.id === item.id ? onRename(i) : i)) }
    if (await apply(change)) setSheet(null)
  }

  async function move(item: T, step: -1 | 1) {
    setSheet(null)
    await onSave(moveItem(items, item.id, step))
  }

  const item = sheet?.item
  const at = item ? visible.indexOf(item) : -1

  return (
    <>
      <section className="card list-card list-editor">
        {visible.map((i) => (
          <SwipeToDelete key={i.id} onDelete={() => void remove(i)}>
            <button type="button" className="list-row" onClick={() => setSheet({ item: i })}>
              <span className="list-text">
                <span className="list-title">{i.label}</span>
                {meta?.(i) && <span className="list-meta">{meta(i)}</span>}
              </span>
              <Icon name="pencil" size={17} className="chevron" />
            </button>
          </SwipeToDelete>
        ))}
        <button type="button" className="list-row list-add" onClick={() => setSheet({})}>
          <span className="list-add-icon">
            <Icon name="plus" size={18} />
          </span>
          <span className="list-title">{words.add}</span>
        </button>
      </section>

      {hidden.length > 0 && (
        <>
          <h2 className="section-title">
            Κρυμμένα <span className="section-meta">{words.hiddenTitle}</span>
          </h2>
          <section className="card list-card">
            {hidden.map((i) => (
              <div key={i.id} className="list-row">
                <span className="list-text">
                  <span className="list-title">{i.label}</span>
                  {meta?.(i) && <span className="list-meta">{meta(i)}</span>}
                </span>
                <button type="button" className="text-btn" onClick={() => void onSave(restoreItem(items, i.id))}>
                  Επαναφορά
                </button>
              </div>
            ))}
          </section>
        </>
      )}

      {sheet && (
        <NameSheet
          title={item ? 'Μετονομασία' : words.add}
          initial={item?.label}
          onSave={(name) => void save(name)}
          onClose={() => setSheet(null)}
        >
          {item && (
            <>
              <button type="button" className="sheet-action" disabled={at <= 0} onClick={() => void move(item, -1)}>
                <Icon name="arrowUp" size={18} />
                Πιο πάνω
              </button>
              <button
                type="button"
                className="sheet-action"
                disabled={at >= visible.length - 1}
                onClick={() => void move(item, 1)}
              >
                <Icon name="arrowDown" size={18} />
                Πιο κάτω
              </button>
              <button type="button" className="sheet-action is-danger" onClick={() => void remove(item)}>
                <Icon name="trash" size={18} />
                Αφαίρεση
              </button>
            </>
          )}
        </NameSheet>
      )}
    </>
  )
}
