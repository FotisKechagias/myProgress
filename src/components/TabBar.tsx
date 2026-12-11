import { useLayoutEffect, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import type { IconName } from './iconNames'

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Αρχική', icon: 'homeFill' },
  { to: '/apps', label: 'Εφαρμογές', icon: 'appsFill' },
  { to: '/calendar', label: 'Ημερολόγιο', icon: 'calendarFill' },
  { to: '/settings', label: 'Ρυθμίσεις', icon: 'gearFill' },
]

// Main screens only: forms, the note editor and timers keep the whole screen (and room for the keyboard).
const SHOWN = new Set([
  '/',
  '/apps',
  '/calendar',
  '/settings',
  '/finance',
  '/finance/history',
  '/diet',
  '/diet/plan',
  '/diet/meals',
  '/diet/water',
  '/workout',
  '/programming',
  '/programming/study',
  '/jw',
  '/jw/service',
  '/jw/starts',
  '/jw/study',
  '/jw/talks',
  '/jw/reading',
  '/notebook',
])

/** Home, the calendar and settings are tabs of their own; every section belongs to "Εφαρμογές". */
function activeTab(pathname: string) {
  if (pathname === '/') return '/'
  return TABS.find((t) => t.to !== '/' && pathname.startsWith(t.to))?.to ?? '/apps'
}

export default function TabBar() {
  const { pathname } = useLocation()
  const visible = SHOWN.has(pathname)

  useLayoutEffect(() => {
    document.body.classList.toggle('has-tabbar', visible)
  }, [visible])

  if (!visible) return null
  const active = activeTab(pathname)
  return (
    <div className="tabbar-dock">
      <nav className="tabbar" aria-label="Κύριες οθόνες">
        {/* The light behind the selected tab: it slides to the new one, like iOS 26's glass. */}
        <span
          className="tab-pill"
          aria-hidden="true"
          style={{ '--tab-i': TABS.findIndex((t) => t.to === active) } as CSSProperties}
        />
        {TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className={active === t.to ? 'tab is-on' : 'tab'}
            aria-current={active === t.to ? 'page' : undefined}
            onClick={(e) => {
              // Already on this tab's page: back to the top, as on the iPhone.
              if (pathname === t.to) {
                e.preventDefault()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
          >
            <Icon name={t.icon} size={23} />
            <span>{t.label}</span>
          </Link>
        ))}
      </nav>
      {/* Beside the tabs, as iOS 26 sets its search apart: one sentence, typed or dictated, becomes entries. */}
      <Link to="/quick" className="tabbar-quick" aria-label="Γρήγορη καταχώριση">
        <Icon name="plus" size={28} />
      </Link>
    </div>
  )
}
