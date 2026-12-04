import type { CSSProperties } from 'react'

interface SegmentedProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}

/** iOS-style segmented control: one choice out of a few. */
export default function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  // The white thumb under the chosen option slides from one to the other (see .segmented.has-thumb).
  const i = options.findIndex((o) => o.value === value)
  const thumb = i >= 0 ? ({ '--seg-i': i, '--seg-n': options.length } as CSSProperties) : undefined
  return (
    <div className={thumb ? 'segmented has-thumb' : 'segmented'} role="radiogroup" aria-label={label} style={thumb}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'segment is-on' : 'segment'}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
