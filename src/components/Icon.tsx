import type { CSSProperties } from 'react'
import { GLYPHS, type GlyphName } from './glyphs'
import type { IconName } from './iconNames'

export type { IconName }

/** The app's icons, all from one set (Phosphor): bold lines for actions, filled ones for the tab bar. */
const GLYPH: Record<IconName, GlyphName> = {
  wallet: 'wallet-bold',
  bowl: 'bowl-food-bold',
  dumbbell: 'barbell-bold',
  code: 'code-bold',
  book: 'book-open-bold',
  calendar: 'calendar-blank-bold',
  settings: 'sliders-horizontal-bold',
  chevronLeft: 'caret-left-bold',
  chevronRight: 'caret-right-bold',
  download: 'download-simple-bold',
  upload: 'upload-simple-bold',
  share: 'export-bold',
  shield: 'shield-check-bold',
  clock: 'clock-bold',
  close: 'x-bold',
  plus: 'plus-bold',
  minus: 'minus-bold',
  pencil: 'pencil-simple-bold',
  trash: 'trash-bold',
  archive: 'archive-bold',
  repeat: 'repeat-bold',
  ticket: 'ticket-bold',
  coffee: 'coffee-bold',
  utensils: 'fork-knife-bold',
  cart: 'shopping-cart-simple-bold',
  dots: 'dots-three-bold',
  homeFill: 'house-fill',
  appsFill: 'squares-four-fill',
  calendarFill: 'calendar-dots-fill',
  gearFill: 'gear-six-fill',
  ellipsis: 'dots-three-bold',
  banknote: 'money-bold',
  bell: 'bell-bold',
  folder: 'folder-simple-bold',
  note: 'note-bold',
  notebook: 'notebook-bold',
  play: 'play-fill',
  pause: 'pause-fill',
  search: 'magnifying-glass-bold',
  list: 'list-bullets-bold',
  listOrdered: 'list-numbers-bold',
  codeBlock: 'code-block-bold',
  quote: 'quotes-bold',
  undo: 'arrow-u-up-left-bold',
  redo: 'arrow-u-up-right-bold',
  image: 'image-bold',
  mic: 'microphone-bold',
  home: 'house-bold',
  moon: 'moon-bold',
  gauge: 'gauge-bold',
  target: 'target-bold',
  check: 'check-bold',
  apps: 'squares-four-bold',
  drop: 'drop-bold',
  arrowUp: 'arrow-up-bold',
  arrowDown: 'arrow-down-bold',
  eyeSlash: 'eye-slash-bold',
  lock: 'lock-simple-bold',
  flame: 'flame-fill',
  dice: 'dice-five-bold',
  checklist: 'list-checks-bold',
  pin: 'push-pin-bold',
  unpin: 'push-pin-slash-bold',
  place: 'map-pin-bold',
  transfer: 'arrows-left-right-bold',
  copy: 'copy-bold',
  sort: 'sort-ascending-bold',
}

/** One Phosphor glyph, in the text colour (or the colour given). Decorative: the text beside it says what it is. */
export function Glyph({
  name,
  size = 24,
  className,
  style,
}: {
  name: GlyphName
  size?: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

export function Icon({ name, size = 24, className }: IconProps) {
  return <Glyph name={GLYPH[name]} size={size} className={className} />
}
