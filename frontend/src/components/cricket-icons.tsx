import { Cake, CalendarCheck, Hand, MapPin, Shield, Trophy, type LucideIcon } from 'lucide-react'
import { normRole } from './squad'

/** Line icons drawn like lucide's (24px box, currentColor stroke), for the cricket things lucide doesn't have. */
type IconProps = { className?: string; strokeWidth?: number; style?: React.CSSProperties }

const svg = (children: React.ReactNode) =>
  function CricketIcon({ className, strokeWidth = 2, style }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
        {children}
      </svg>
    )
  }

export const BatIcon = svg(
  <g transform="rotate(40 12 12)">
    <path d="M12 1.5v6.5" />
    <path d="M9 8h6v11.5a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" />
  </g>,
)

export const BallIcon = svg(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M5.2 6.2c3.9 3.3 3.9 8.3 0 11.6" />
    <path d="M18.8 6.2c-3.9 3.3-3.9 8.3 0 11.6" />
  </>,
)

export const StumpsIcon = svg(
  <>
    <path d="M7 21V8M12 21V8M17 21V8" />
    <path d="M6 5h5.5M12.5 5H18" />
  </>,
)

export const AllRounderIcon = svg(
  <>
    <g transform="rotate(40 9 12)">
      <path d="M9 2v5" />
      <path d="M6.8 7h4.4v10a1.7 1.7 0 0 1-1.7 1.7H8.5A1.7 1.7 0 0 1 6.8 17z" />
    </g>
    <circle cx="17.5" cy="17.5" r="3.5" />
  </>,
)

type Icon = LucideIcon | ReturnType<typeof svg>

/** The icon for a player's role: a bat for batters, a ball for bowlers, stumps for keepers. */
export function roleIcon(role: string): Icon {
  return { Batsman: BatIcon, Bowler: BallIcon, 'Wicket-keeper': StumpsIcon, 'All-rounder': AllRounderIcon }[normRole(role)]
}

/** An icon for a detail by its label ("Batting", "Bowling skills", "Age"…), or null when nothing fits. */
export function detailIcon(label: string): Icon | null {
  const l = label.toLowerCase()
  if (/\bbowl/.test(l)) return BallIcon
  if (/\bbat/.test(l)) return BatIcon
  if (/\bwk\b|keep|wicket/.test(l)) return StumpsIcon
  if (/all[\s-]?round/.test(l)) return AllRounderIcon
  if (/field/.test(l)) return Hand
  if (/\bage\b|birth|dob/.test(l)) return Cake
  if (/city|town|village|area|location|place|address/.test(l)) return MapPin
  if (/avail|date/.test(l)) return CalendarCheck
  if (/team|club/.test(l)) return Shield
  if (/experience|matches|played|record|achievement/.test(l)) return Trophy
  return null
}
