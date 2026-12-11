'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Gift, KeyRound, Lock, MonitorPlay, Palette, UserRound } from 'lucide-react'
import { isOwnerOnly, useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'

/** `organiser` pages are about running auctions; team owners who don't run any only get the rest. */
const ITEMS = [
  { href: '/account/theme', label: 'Theme', icon: Palette, organiser: true },
  { href: '/account/screen', label: 'Screen display', icon: MonitorPlay, organiser: true },
  { href: '/account', label: 'Profile', icon: UserRound },
  { href: '/account/password', label: 'Password', icon: Lock },
  { href: '/account/feedback', label: 'Feedback & rewards', icon: Gift, organiser: true },
  { href: '/account/plan', label: 'Plan activation', icon: KeyRound, organiser: true },
]

/** The settings pages this user can open. */
const itemsFor = (ownerOnly: boolean) => ITEMS.filter((it) => !(ownerOnly && it.organiser))

export function AccountNav() {
  const path = usePathname()
  const { user } = useAuth()
  const items = itemsFor(isOwnerOnly(user))
  return (
    <nav className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto md:w-56 md:flex-col" aria-label="Account">
      {items.map((it) => {
        const active = it.href === '/account' ? path === '/account' : path.startsWith(it.href)
        return (
          <Link key={it.href} href={it.href} className={cn('inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', active ? 'bg-lime-bright text-on-accent' : 'text-ink-300 hover:bg-white/5 hover:text-white')}>
            <it.icon className="h-4 w-4" />
            {it.label}
            {it.href === '/account/feedback' && !!user?.rewardPoints && <span className={cn('ml-auto rounded-full px-1.5 text-[10px] font-bold', active ? 'bg-black/15' : 'bg-gold/15 text-gold')}>{user.rewardPoints}</span>}
          </Link>
        )
      })}
    </nav>
  )
}

/** Settings pages are short forms; only the theme and screen editors (options + live preview) use the full width. */
export function SettingsContent({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const { user } = useAuth()
  // Team owners who don't run auctions have no theme, screen, plan or feedback pages: send them to Profile.
  const blocked = isOwnerOnly(user) && !itemsFor(true).some((it) => (it.href === '/account' ? path === '/account' : path.startsWith(it.href)))
  useEffect(() => {
    if (blocked) router.replace('/account')
  }, [blocked, router])
  if (blocked) return null
  const wide = path.startsWith('/account/theme') || path.startsWith('/account/screen')
  return <div className={cn('min-w-0 flex-1', !wide && 'max-w-3xl')}>{children}</div>
}
