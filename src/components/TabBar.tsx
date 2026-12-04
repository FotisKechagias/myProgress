import { useLayoutEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import type { IconName } from './iconNames'

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Αρχική', icon: 'home' },
  { to: '/apps', label: 'Εφαρμογές', icon: 'apps' },
  { to: '/calendar', label: 'Ημερολόγιο', icon: 'calendar' },
  { to: '/settings', label: 'Ρυθμίσεις', icon: 'settings' },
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
    <nav className="tabbar" aria-label="Κύριες οθόνες">
      {TABS.map((t) => (
        <Link key={t.to} to={t.to} className={active === t.to ? 'tab is-on' : 'tab'} aria-current={active === t.to ? 'page' : undefined}>
          <Icon name={t.icon} size={22} />
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  )
}
