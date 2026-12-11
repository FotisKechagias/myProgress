import { useLocation } from 'react-router'
import { useWallpaper } from '../lib/wallpaper'
import { backdropUrl, wallpaperUrl, type PhotoName } from './photos'

/** Each section's pages (forms included) stand on its photo, blurred; the first match wins. */
const SECTIONS: [RegExp, PhotoName][] = [
  [/^\/finance/, 'finance'],
  [/^\/diet\/water/, 'water'],
  [/^\/diet\/meals/, 'meals'],
  [/^\/diet/, 'diet'],
  [/^\/workout/, 'workout'],
  [/^\/programming\/study/, 'study'],
  [/^\/programming/, 'programming'],
  [/^\/jw\/service/, 'service'],
  [/^\/jw\/reading/, 'reading'],
  [/^\/jw\/starts/, 'jw-starts'],
  [/^\/jw\/study/, 'jw-study'],
  [/^\/jw\/talks/, 'jw-talks'],
  [/^\/jw/, 'jw'],
  [/^\/notebook/, 'notebook'],
  [/^\/goals/, 'goals'],
  [/^\/insights/, 'insights'],
  [/^\/summary/, 'summary'],
  [/^\/day-close/, 'dayclose'],
  [/^\/welcome/, 'welcome'],
]

export const sectionPhoto = (path: string) => SECTIONS.find(([re]) => re.test(path))?.[1]

/**
 * What the glass stands on, behind every page: the section's photo, blurred and veiled,
 * or elsewhere the home screen's wallpaper (clearer on the home screen itself, as on the iPhone).
 */
export default function Backdrop() {
  const { pathname } = useLocation()
  const wallpaper = useWallpaper()
  const photo = sectionPhoto(pathname)
  const home = pathname === '/'
  const url = photo ? backdropUrl(photo) : wallpaper === 'none' ? null : wallpaperUrl(wallpaper)
  const kind = photo ? 'is-section' : home ? 'is-home' : 'is-wallpaper'
  return (
    <div
      key={url ?? 'none'}
      className={`backdrop ${kind}`}
      style={url ? { backgroundImage: `url("${url}")` } : undefined}
      aria-hidden="true"
    />
  )
}
