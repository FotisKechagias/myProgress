import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useGoBack } from '../lib/useGoBack'
import { Icon } from './Icon'

interface TopBarProps {
  /** Where "back" goes when there is no previous screen. */
  back: string
  backLabel: string
  right?: ReactNode
}

/** "Αποθήκευση" at the top right, as in iPhone apps: reachable even with the keyboard open. */
export function SaveButton({ form }: { form: string }) {
  return (
    <button type="submit" form={form} className="text-btn text-btn--strong">
      Αποθήκευση
    </button>
  )
}

/** Link state for screens opened from the home page, so their back button says "Αρχική". */
export const FROM_HOME = { backLabel: 'Αρχική' }

export default function TopBar({ back, backLabel, right }: TopBarProps) {
  const goBack = useGoBack(back)
  // A screen opened with a back label in its link state (see FROM_HOME) goes back there.
  const label = (useLocation().state as { backLabel?: string } | null)?.backLabel ?? backLabel
  return (
    <div className="topbar">
      <button type="button" className="back-link" onClick={goBack}>
        <Icon name="chevronLeft" size={22} />
        <span>{label}</span>
      </button>
      {right && <div className="topbar-actions">{right}</div>}
    </div>
  )
}
