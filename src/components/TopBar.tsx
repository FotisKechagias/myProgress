import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './Icon'

interface TopBarProps {
  back: string
  backLabel: string
  right?: ReactNode
}

export default function TopBar({ back, backLabel, right }: TopBarProps) {
  return (
    <div className="topbar">
      <Link to={back} className="back-link">
        <Icon name="chevronLeft" size={22} />
        <span>{backLabel}</span>
      </Link>
      {right}
    </div>
  )
}
