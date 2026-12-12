import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { markSeen, takeUnseen, type Release } from '../lib/whatsNew'
import { readFlag } from '../lib/storage'
import { WELCOME_FLAG } from '../pages/Welcome'
import { Art } from './Art'
import { Icon } from './Icon'

/** The new things of some releases, newest first; each opens where it can be tried. */
export function WhatsNewSheet({ releases, onClose }: { releases: Release[]; onClose: () => void }) {
  const navigate = useNavigate()
  const things = releases.flatMap((r) => r.things)
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet whats-new" role="dialog" aria-label="Τι νέο" onClick={(e) => e.stopPropagation()}>
        <div className="whats-new-head">
          <h2 className="sheet-title">Τι νέο</h2>
          <span className="whats-new-version">έκδοση {__APP_VERSION__}</span>
        </div>
        <ul className="whats-new-list">
          {things.map((t) => (
            <li key={t.title}>
              <button
                type="button"
                className="whats-new-item"
                disabled={!t.to}
                onClick={() => {
                  onClose()
                  if (t.to) void navigate(t.to)
                }}
              >
                <Art name={t.art} size={36} className="row-art" />
                <span className="list-text">
                  <span className="list-title">{t.title}</span>
                  <span className="list-meta">{t.text}</span>
                </span>
                {t.to && <Icon name="chevronRight" size={18} className="chevron" />}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Εντάξει
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** After an update, once, on the home page: what the new versions brought. */
export default function WhatsNew() {
  const { pathname } = useLocation()
  const [releases, setReleases] = useState<Release[] | null>(null)

  useEffect(() => {
    if (releases !== null || pathname !== '/') return
    // A moment after the home page is up, so it does not cover the first look at it.
    const timer = setTimeout(() => setReleases(takeUnseen(__APP_VERSION__, readFlag(WELCOME_FLAG))), 900)
    return () => clearTimeout(timer)
  }, [pathname, releases])

  if (!releases?.length || pathname !== '/') return null
  return (
    <WhatsNewSheet
      releases={releases}
      onClose={() => {
        markSeen(__APP_VERSION__)
        setReleases([])
      }}
    />
  )
}
