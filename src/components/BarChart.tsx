import { useState } from 'react'

export interface BarDatum {
  key: string
  /** Short label under the bar, e.g. "Δεκ" or "30/11". */
  label: string
  value: number
  /** Full value text for the tooltip, e.g. "12,5 ώρες". */
  display: string
}

const W = 340
const H = 150
const TOP = 26
const BOTTOM = 22
const PLOT = H - TOP - BOTTOM

/** A bar with 4 px rounded top corners, square on the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/**
 * One series over time, in the module's colour (--accent): the bar with its value (the latest, or the one
 * tapped) in full colour, the rest in a light tint, as in Apple's Fitness. The lists under each chart give the same numbers as a table.
 */
export default function BarChart({ title, bars: all }: { title: string; bars: BarDatum[] }) {
  const [active, setActive] = useState<number | null>(null)
  // Periods before the first one with data are left out (a new app would otherwise show mostly empty bars).
  const first = all.findIndex((b) => b.value > 0)
  const bars = first > 0 ? all.slice(first) : all
  if (bars.length < 2) return null

  const max = Math.max(...bars.map((b) => b.value), 1)
  const slot = W / bars.length
  const barW = Math.min(26, slot - 6)
  const shown = active ?? bars.length - 1
  const labelEvery = bars.length > 8 ? 2 : 1

  return (
    <figure className="card chart">
      <figcaption className="card-title">{title}</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart-svg"
        role="img"
        aria-label={`${title}: ${bars.map((b) => `${b.label} ${b.display}`).join(', ')}`}
        onPointerLeave={() => setActive(null)}
      >
        <line x1="0" x2={W} y1={TOP + PLOT} y2={TOP + PLOT} className="chart-baseline" />
        {bars.map((b, i) => {
          const h = (b.value / max) * PLOT
          const x = i * slot + (slot - barW) / 2
          const cx = i * slot + slot / 2
          return (
            <g key={b.key}>
              {h > 0 && (
                <path
                  d={barPath(x, TOP + PLOT - h, barW, h)}
                  className={i === shown ? 'chart-bar is-on' : 'chart-bar'}
                />
              )}
              {i % labelEvery === (bars.length - 1) % labelEvery && (
                <text x={cx} y={H - 6} className="chart-label" textAnchor="middle">
                  {b.label}
                </text>
              )}
              {i === shown && (
                <text x={Math.min(Math.max(cx, 40), W - 40)} y={TOP + PLOT - h - 8} className="chart-value" textAnchor="middle">
                  {b.display}
                </text>
              )}
              {/* Hit area larger than the bar. */}
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onClick={() => setActive(i)}
              />
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
