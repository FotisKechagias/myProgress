import type { ReactNode } from 'react'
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

export default function TopBar({ back, backLabel, right }: TopBarProps) {
  const goBack = useGoBack(back)
  return (
    <div className="topbar">
      <button type="button" className="back-link" onClick={goBack}>
        <Icon name="chevronLeft" size={22} />
        <span>{backLabel}</span>
      </button>
      {right && <div className="topbar-actions">{right}</div>}
    </div>
  )
}
