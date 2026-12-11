import type { CSSProperties } from 'react'
import { ART, type ArtName } from './artNames'
import { Glyph } from './Icon'

/**
 * A coloured icon: a white glyph on a tile of its colour, like the icons in the iPhone's Settings,
 * or (plain) the glyph alone in its colour. Decorative: the text next to it says what it is.
 */
export function Art({
  name,
  size = 28,
  className,
  plain,
}: {
  name: ArtName
  size?: number
  className?: string
  plain?: boolean
}) {
  const { glyph, color } = ART[name]
  const classes = (base: string) => (className ? `${base} ${className}` : base)
  if (plain) return <Glyph name={glyph} size={size} className={classes('art art--plain')} style={{ color }} />
  return (
    <span
      className={classes('art')}
      style={{ '--art': color, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      <Glyph name={glyph} size={Math.round(size * 0.6)} />
    </span>
  )
}

/** A white glyph on a round badge of its colour (or of the --accent the style gives), like the categories in a bank app. */
export function ArtBadge({ name, size = 40, style }: { name: ArtName; size?: number; style?: CSSProperties }) {
  return (
    <span
      className="art-badge"
      style={{ '--art': ART[name].color, ...style, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      <Glyph name={ART[name].glyph} size={Math.round(size * 0.55)} />
    </span>
  )
}

