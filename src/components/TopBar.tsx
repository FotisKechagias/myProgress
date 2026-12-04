import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react'
import { useLocation } from 'react-router'
import { okToLeave } from '../lib/unsaved'
import { useGoBack } from '../lib/useGoBack'
import { Icon } from './Icon'

interface TopBarProps {
  /** Where "back" goes when there is no previous screen. None on the tab bar's own pages, as on the iPhone. */
  back?: string
  backLabel?: string
  right?: ReactNode
}

/** The main action at the top right, as in iOS 26: a ✓ in a tinted circle (the word is for VoiceOver). */
function ConfirmButton({ label, ...props }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...props} className="text-btn text-btn--strong confirm-btn">
      <Icon name="check" size={22} />
      <span className="sr-only">{label}</span>
    </button>
  )
}

/** "Αποθήκευση" at the top right: reachable even with the keyboard open. */
export function SaveButton({ form }: { form: string }) {
  return <ConfirmButton type="submit" form={form} label="Αποθήκευση" />
}

/** "Τέλος" for an edit mode. */
export function DoneButton({ onClick }: { onClick: () => void }) {
  return <ConfirmButton onClick={onClick} label="Τέλος" />
}

/** Link state for screens opened from the home page, so their back button goes back there. */
export const FROM_HOME = { backLabel: 'Αρχική' }

export default function TopBar({ back, backLabel = '', right }: TopBarProps) {
  // A screen opened with a back label in its link state (see FROM_HOME) goes back there.
  const location = useLocation()
  const label = (location.state as { backLabel?: string } | null)?.backLabel ?? backLabel
  const bar = useRef<HTMLDivElement>(null)
  const title = useInlineTitle(bar, location.pathname)
  return (
    <div className="topbar" ref={bar}>
      {back ? <BackButton back={back} label={label} /> : <span />}
      <span className={title.shown ? 'topbar-title is-shown' : 'topbar-title'} aria-hidden="true">
        {title.text}
      </span>
      {right ? <div className="topbar-actions">{right}</div> : <span />}
    </div>
  )
}

/** A chevron in a glass circle, or ✕ for "Άκυρο" on a form. The name is there for VoiceOver. */
function BackButton({ back, label }: { back: string; label: string }) {
  const goBack = useGoBack(back)
  const cancel = label === 'Άκυρο'
  return (
    <button
      type="button"
      className={cancel ? 'back-link back-link--close' : 'back-link'}
      onClick={() => okToLeave() && goBack()}
    >
      <Icon name={cancel ? 'close' : 'chevronLeft'} size={cancel ? 20 : 24} />
      <span className="sr-only">{label}</span>
    </button>
  )
}

/** The page's big title, small in the middle of the top bar once it has scrolled under it (as on the iPhone). */
function useInlineTitle(bar: RefObject<HTMLDivElement | null>, path: string) {
  const [title, setTitle] = useState({ text: '', shown: false })
  useEffect(() => {
    const big = bar.current?.closest('.page')?.querySelector<HTMLElement>('.large-title, .day-title h1')
    if (!bar.current || !big) return
    const under = Math.round(bar.current.getBoundingClientRect().bottom)
    const watch = new IntersectionObserver(
      ([e]) => setTitle({ text: big.textContent ?? '', shown: !e.isIntersecting }),
      { rootMargin: `-${under}px 0px 0px 0px` },
    )
    watch.observe(big)
    return () => watch.disconnect()
  }, [bar, path])
  return title
}
