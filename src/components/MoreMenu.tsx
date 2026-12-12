import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Icon } from './Icon'
import type { IconName } from './iconNames'

export interface MoreItem {
  label: string
  icon: IconName
  /** A page to open, or… */
  to?: string
  /** The link's state, e.g. the back label of the page it opens. */
  state?: unknown
  /** …something to do. */
  onClick?: () => void
  /** Small text after the label, e.g. how many there are. */
  meta?: string
  danger?: boolean
}

/**
 * The "⋯" button at the top right of a page. Settings and rarely used actions live in its menu,
 * so the page itself shows only what is used every day.
 */
export default function MoreMenu({ items }: { items: (MoreItem | false | null | undefined)[] }) {
  const button = useRef<HTMLButtonElement>(null)
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const shown = items.filter((i): i is MoreItem => !!i)

  function open() {
    const r = button.current!.getBoundingClientRect()
    setPlace({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) })
  }
  const close = () => setPlace(null)

  useEffect(() => {
    if (!place) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPlace(null)
    const onScroll = () => setPlace(null)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll)
    }
  }, [place])

  if (shown.length === 0) return null

  return (
    <>
      <button
        ref={button}
        type="button"
        className="more-btn"
        aria-label="Περισσότερα"
        aria-haspopup="menu"
        aria-expanded={!!place}
        onClick={() => (place ? close() : open())}
      >
        <Icon name="ellipsis" size={22} />
      </button>
      {place &&
        // On <body>, outside the sliding screen, so "fixed" means the display.
        createPortal(
          <div className="menu-backdrop" onClick={close}>
            <div className="menu" role="menu" aria-label="Περισσότερα" style={place} onClick={(e) => e.stopPropagation()}>
              {shown.map((item) => {
                const content = (
                  <>
                    <span className="menu-label">
                      {item.label}
                      {item.meta && <small>{item.meta}</small>}
                    </span>
                    <Icon name={item.icon} size={20} />
                  </>
                )
                const className = item.danger ? 'menu-item is-danger' : 'menu-item'
                return item.to ? (
                  <Link key={item.label} to={item.to} state={item.state} role="menuitem" className={className} onClick={close}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    className={className}
                    onClick={() => {
                      close()
                      item.onClick?.()
                    }}
                  >
                    {content}
                  </button>
                )
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
