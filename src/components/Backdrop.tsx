import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router'
import { useWallpaper } from '../lib/wallpaper'
import { wallpaperUrl } from './photos'

/** The tab bar's own pages, on soft colours; the sections' pages stay plain, as in Apple's apps. */
const SOFT = /^\/(apps|calendar|settings)(\/|$)/

/**
 * What the page stands on. The home screen: its wallpaper, under widgets of glass (as on the iPhone's
 * home screen). Εφαρμογές, Ημερολόγιο, Ρυθμίσεις: soft colour fields. Everything else: the plain
 * background, its photo at the top. `<html data-backdrop>` tells the CSS which (cards are glass only
 * where there is something behind them).
 */
export default function Backdrop() {
  const { pathname } = useLocation()
  const wallpaper = useWallpaper()
  const kind = pathname === '/' ? (wallpaper === 'none' ? 'plain' : 'home') : SOFT.test(pathname) ? 'soft' : 'plain'
  useLayoutEffect(() => {
    document.documentElement.dataset.backdrop = kind
  }, [kind])
  if (kind === 'plain') return null
  const url = wallpaperUrl(kind === 'home' && wallpaper !== 'none' ? wallpaper : 'aurora')
  return (
    <div key={url} className={`backdrop is-${kind}`} style={{ backgroundImage: `url("${url}")` }} aria-hidden="true" />
  )
}
