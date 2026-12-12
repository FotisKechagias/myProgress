import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { setPriorityDone, type weekOnHome } from '../lib/priorities'
import { showToast } from '../lib/toast'
import { Icon } from './Icon'
import { FROM_HOME } from './TopBar'
import { haptic } from '../lib/haptics'

const STYLE = { '--accent': 'var(--c-week)' } as CSSProperties
type Week = NonNullable<Awaited<ReturnType<typeof weekOnHome>>>

/**
 * Next to the date on the home page (no room taken from the day): the week's next priority, ticked off
 * with one tap. On Sunday, and on a Monday without any, an invitation to set them.
 */
export default function WeekChip({ week }: { week: Week }) {
  if (week.kind === 'plan') {
    return (
      <Link to="/summary/week" state={FROM_HOME} className="week-chip" style={STYLE}>
        <span className="week-chip-main">
          <span className="week-chip-label">
            <Icon name="target" size={13} />
            {week.next ? 'Επόμενη εβδομάδα' : 'Αυτή η εβδομάδα'}
          </span>
          <span className="week-chip-text">Όρισε 3 προτεραιότητες</span>
        </span>
        <Icon name="chevronRight" size={16} className="chevron" />
      </Link>
    )
  }

  const done = week.list.filter((p) => p.done).length
  const next = week.list.findIndex((p) => !p.done)
  const text = next >= 0 ? week.list[next].text : 'Έγιναν όλες'

  function markDone() {
    haptic()
    void setPriorityDone(week.monday, next, true)
    showToast(text, {
      action: { label: 'Αναίρεση', run: () => void setPriorityDone(week.monday, next, false) },
      glyph: 'target-fill',
      color: 'var(--accent)',
    })
  }

  return (
    <div className="week-chip" style={STYLE}>
      <Link to="/summary/week" state={FROM_HOME} className="week-chip-main">
        <span className="week-chip-label">
          <Icon name="target" size={13} />
          Εβδομάδα · {done}/{week.list.length}
        </span>
        <span className="week-chip-text">{text}</span>
      </Link>
      {next >= 0 ? (
        <button type="button" className="week-chip-check" aria-label={`Έγινε: ${text}`} onClick={markDone}>
          <Icon name="check" size={18} />
        </button>
      ) : (
        <span className="week-chip-check is-done" role="img" aria-label="Έγιναν όλες">
          <Icon name="check" size={18} />
        </span>
      )}
    </div>
  )
}
