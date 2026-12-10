import type { ReactNode } from 'react'
import type { IconName } from './iconNames'

export type { IconName }

const PATHS: Record<IconName, ReactNode> = {
  wallet: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="2.5" />
      <path d="M21 10h-4.5a2.5 2.5 0 0 0 0 5H21" />
      <path d="M16.5 12.5h.01" />
    </>
  ),
  bowl: (
    <>
      <path d="M3 11h18a9 9 0 0 1-18 0Z" />
      <path d="M8 3.5c-1 1 1 2 0 4M12 3.5c-1 1 1 2 0 4M16 3.5c-1 1 1 2 0 4" />
    </>
  ),
  dumbbell: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
  book: (
    <>
      <path d="M12 7c-1.6-1.6-4-2.2-9-2.2v13.4c5 0 7.4.6 9 2.2 1.6-1.6 4-2.2 9-2.2V4.8c-5 0-7.4.6-9 2.2Z" />
      <path d="M12 7v13.4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  chevronLeft: <path d="m15 18-6-6 6-6" />,
  chevronRight: <path d="m9 18 6-6-6-6" />,
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 17v1.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V17" />,
  upload: <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 17v1.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V17" />,
  share: (
    <path d="M12 3v12M8 7l4-4 4 4M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5.5c0 4.2 2.9 8 7 9.5 4.1-1.5 7-5.3 7-9.5V6Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  flame: (
    <path d="M12 21.5c3.6 0 6.5-2.7 6.5-6.3 0-3.8-2.6-6.2-4.3-8.7-.4 1.9-1.4 3.2-2.9 3.8.3-2.9-.6-5.6-3-7.8.1 3.6-2.2 5.6-3.6 7.9-.8 1.4-1.2 2.9-1.2 4.8 0 3.6 2.9 6.3 6.5 6.3Z" />
  ),
  apps: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  drop: <path d="M12 3.5s-6 6.4-6 10.9a6 6 0 0 0 12 0c0-4.5-6-10.9-6-10.9Z" />,
  minus: <path d="M5 12h14" />,
  pencil: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />,
  archive: (
    <>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  notebook: (
    <>
      <rect x="5" y="3" width="15" height="18" rx="2.5" />
      <path d="M9.5 8.5h6M9.5 12.5h6M9.5 16.5h3.5M3 7.5h4M3 12h4M3 16.5h4" />
    </>
  ),
  gauge: (
    <>
      <path d="M3.5 17a9 9 0 1 1 17 0" />
      <path d="m12 14 4-5" />
      <circle cx="12" cy="14.5" r="1.2" />
    </>
  ),
  repeat: <path d="m17 2 3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4" />,
  ticket: (
    <>
      <path d="M4 6h16a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-4V7a1 1 0 0 1 1-1Z" />
      <path d="M14 6v2M14 11v2M14 16v2" />
    </>
  ),
  coffee: (
    <>
      <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" />
      <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.8.8.8 1.7 0 2.5M12 3.5c-.8.8.8 1.7 0 2.5" />
    </>
  ),
  utensils: (
    <>
      <path d="M4 3v6a3 3 0 0 0 3 3v9M7 3v5M10 3v6a3 3 0 0 1-3 3" />
      <path d="M19 15V3a4 4 0 0 0-4 4v6c0 1.1.9 2 2 2h2Zm0 0v6" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="20" r="1.4" />
      <circle cx="17" cy="20" r="1.4" />
      <path d="M3 4h2.2l2.1 10.3a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1" />
    </>
  ),
  dots: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h.01M12 12h.01M16 12h.01" />
    </>
  ),
  // The "⋯" of the top bar: three solid dots, as on the iPhone.
  ellipsis: (
    <g fill="currentColor" stroke="none">
      <circle cx="5.5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="18.5" cy="12" r="1.8" />
    </g>
  ),
  banknote: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </>
  ),
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
  note: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  play: <path d="M7 5v14l12-7Z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  listOrdered: <path d="M10 6h10M10 12h10M10 18h10M4 4.5h1.5V9M4 9h3M4 14.5h3l-3 4h3" />,
  codeBlock: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m9.5 10-2 2 2 2M14.5 10l2 2-2 2" />
    </>
  ),
  quote: <path d="M5 7h5v5c0 2.5-1.5 4.5-4 5M14 7h5v5c0 2.5-1.5 4.5-4 5" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />,
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  home: <path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h4.5v-6h4v6h4.5V9.5" />,
  // Solid versions for the tab bar, like SF Symbols' ".fill".
  homeFill: (
    <path
      fill="currentColor"
      stroke="none"
      d="M11.36 3.53a1 1 0 0 1 1.28 0l8 6.67A1 1 0 0 1 21 11v8.5a1.5 1.5 0 0 1-1.5 1.5H15v-5.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21H4.5A1.5 1.5 0 0 1 3 19.5V11a1 1 0 0 1 .36-.8l8-6.67Z"
    />
  ),
  appsFill: (
    <g fill="currentColor" stroke="none">
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.2" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="2.2" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="2.2" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="2.2" />
    </g>
  ),
  calendarFill: (
    <path
      fill="currentColor"
      stroke="none"
      fillRule="evenodd"
      d="M6 3.5h12a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6.5a3 3 0 0 1 3-3ZM3 8.5h18V10H3ZM6.5 12.5h2.2v2.2H6.5ZM10.9 12.5h2.2v2.2h-2.2ZM15.3 12.5h2.2v2.2h-2.2ZM6.5 16.5h2.2v2.2H6.5ZM10.9 16.5h2.2v2.2h-2.2Z"
    />
  ),
  gearFill: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M9.93 4.27L10.39 1.83A10.3 10.3 0 0 1 13.61 1.83L14.07 4.27A8.0 8.0 0 0 1 16.00 5.07L18.05 3.67A10.3 10.3 0 0 1 20.33 5.95L18.93 8.00A8.0 8.0 0 0 1 19.73 9.93L22.17 10.39A10.3 10.3 0 0 1 22.17 13.61L19.73 14.07A8.0 8.0 0 0 1 18.93 16.00L20.33 18.05A10.3 10.3 0 0 1 18.05 20.33L16.00 18.93A8.0 8.0 0 0 1 14.07 19.73L13.61 22.17A10.3 10.3 0 0 1 10.39 22.17L9.93 19.73A8.0 8.0 0 0 1 8.00 18.93L5.95 20.33A10.3 10.3 0 0 1 3.67 18.05L5.07 16.00A8.0 8.0 0 0 1 4.27 14.07L1.83 13.61A10.3 10.3 0 0 1 1.83 10.39L4.27 9.93A8.0 8.0 0 0 1 5.07 8.00L3.67 5.95A10.3 10.3 0 0 1 5.95 3.67L8.00 5.07A8.0 8.0 0 0 1 9.93 4.27ZM8.70 12a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0 -6.6 0Z" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  eyeSlash: (
    <>
      <path d="M10.6 5.6A9.8 9.8 0 0 1 12 5.5c5 0 8.5 4.3 9.5 6.5a12.6 12.6 0 0 1-2.6 3.6M6.4 7.4C4.4 8.8 3.1 10.7 2.5 12c1 2.2 4.5 6.5 9.5 6.5 1.7 0 3.2-.5 4.5-1.2" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
}

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

export function Icon({ name, size = 24, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
