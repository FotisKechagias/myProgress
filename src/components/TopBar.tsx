import type { ReactNode } from 'react'
import { useGoBack } from '../lib/useGoBack'
import { Icon } from './Icon'

interface TopBarProps {
  /** Where "back" goes when there is no previous screen. */
  back: string
  backLabel: string
  right?: ReactNode
}

export default function TopBar({ back, backLabel, right }: TopBarProps) {
  const goBack = useGoBack(back)
  return (
    <div className="topbar">
      <button type="button" className="back-link" onClick={goBack}>
        <Icon name="chevronLeft" size={22} />
        <span>{backLabel}</span>
      </button>
      {right}
    </div>
  )
}
