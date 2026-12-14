'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, BarChart3, ExternalLink, Gavel, PiggyBank, Radio, Star, Users, Wallet, X } from 'lucide-react'
import { StumpsIcon } from '@/components/cricket-icons'
import { toast } from 'sonner'
import { Avatar, EmptyState, PageLoader, PlayerName, StatusBadge } from '@/components/ui'
import { LocalDate } from '@/components/local-date'
import { api } from '@/lib/api'
import { moneyShort } from '@/lib/format'
import { useLiveAuction, type ConnState } from '@/lib/live'
import type { OwnerPlayer, OwnerTeam, OwnerView, ShortlistRange, Snapshot } from '@/lib/types'
import { cn } from '@/lib/cn'

interface OwnerCtx {
  view: OwnerView
  team: OwnerTeam
  shortlist: Set<string>
  toggle: (p: OwnerPlayer) => void
  ranges: Record<string, ShortlistRange>
  /** Save the price range the team plans to buy a player in (shortlisting them if they aren't yet) */
  setRange: (p: OwnerPlayer, range: ShortlistRange) => Promise<boolean>
  snap: Snapshot | null
  conn: ConnState
  viewers: number
  /** Server clock offset, for bid countdowns */
  skew: number
}

const Ctx = createContext<OwnerCtx | null>(null)

export function useOwner() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useOwner must be used inside OwnerFrame')
  return ctx
}

const TABS = [
  { href: '', label: 'Live feed', icon: Radio },
  { href: '/bought', label: 'Bought players', icon: Gavel },
  { href: '/balance', label: 'Balance sheet', icon: Wallet },
  { href: '/purse', label: 'Purse tracker', icon: PiggyBank },
  { href: '/analytics', label: 'Squad balance', icon: BarChart3 },
  { href: '/players', label: 'All players', icon: Users },
  { href: '/shortlist', label: 'Shortlist', icon: Star },
  { href: '/field', label: 'On the field', icon: StumpsIcon },
]

/** A team owner's area for one team: the live player, their squad and analysis, every team's buys, the player list and their shortlist. */
export function OwnerFrame({ teamId, children }: { teamId: string; children: React.ReactNode }) {
  const [view, setView] = useState<OwnerView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shortlist, setShortlist] = useState<string[]>([])
  const [ranges, setRanges] = useState<Record<string, ShortlistRange>>({})

  const load = useCallback(async () => {
    try {
      const v = await api<OwnerView>(`/owner/teams/${teamId}`)
      setView(v)
      setShortlist(v.shortlist)
      setRanges(v.ranges ?? {})
    } catch (e) {
      setError((e as Error).message)
    }
  }, [teamId])

  // The public live link keeps purses, sales and the player on the block up to date.
  const { state: snap, conn, viewers, skew } = useLiveAuction({ liveToken: view?.tournament.liveToken })
  // Refetch only when a sale, unsold call or new player changes the picture — not on every bid.
  const changeKey = snap ? `${snap.counts.sold}|${snap.counts.unsold}|${snap.counts.available}|${snap.tournament.status}|${snap.current?.player.id ?? ''}|${snap.current?.player.status ?? ''}` : ''
  useEffect(() => {
    void load()
  }, [load, changeKey])

  const set = useMemo(() => new Set(shortlist), [shortlist])
  const toggle = useCallback(
    (p: OwnerPlayer) => {
      const on = !set.has(p.id)
      // Optimistic: the star flips at once and rolls back if the server says no.
      setShortlist((s) => (on ? [...s, p.id] : s.filter((id) => id !== p.id)))
      api<{ shortlist: string[]; ranges: Record<string, ShortlistRange> }>(`/owner/teams/${teamId}/shortlist/${p.id}`, { method: on ? 'PUT' : 'DELETE' })
        .then((r) => {
          setShortlist(r.shortlist)
          setRanges(r.ranges)
        })
        .catch((e) => {
          setShortlist((s) => (on ? s.filter((id) => id !== p.id) : [...s, p.id]))
          toast.error((e as Error).message)
        })
      if (on) toast.success(`${p.name} added to your shortlist`)
    },
    [set, teamId],
  )
  const setRange = useCallback(
    async (p: OwnerPlayer, range: ShortlistRange) => {
      try {
        const r = await api<{ shortlist: string[]; ranges: Record<string, ShortlistRange> }>(`/owner/teams/${teamId}/shortlist/${p.id}`, { method: 'PUT', body: { minPrice: range.min, maxPrice: range.max } })
        setShortlist(r.shortlist)
        setRanges(r.ranges)
        return true
      } catch (e) {
        toast.error((e as Error).message)
        return false
      }
    },
    [teamId],
  )

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <EmptyState title="Can’t open this team" action={<Link href="/owner" className="text-sm font-semibold text-lime-glow">Back to my teams</Link>}>
          {error}
        </EmptyState>
      </div>
    )
  }
  if (!view) return <PageLoader />
  const team = view.teams.find((t) => t.id === view.teamId)!
  return (
    <Ctx.Provider value={{ view, team, shortlist: set, toggle, ranges, setRange, snap, conn, viewers, skew }}>
      <Header teamId={teamId} />
      <ShortlistAlert />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</div>
    </Ctx.Provider>
  )
}

function Header({ teamId }: { teamId: string }) {
  const { view, team, shortlist } = useOwner()
  const pathname = usePathname()
  const base = `/owner/${teamId}`
  const t = view.tournament
  return (
    <div className="border-b border-white/5 bg-ink-900/40">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <Link href="/owner" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> My teams
        </Link>
        <div className="flex items-center gap-4">
          <Avatar src={team.logoUrl} name={team.shortName} size={52} rounded="xl" color={team.color} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="line-clamp-1 font-display text-2xl font-bold sm:text-3xl">{team.name}</h1>
              <StatusBadge status={t.status} />
            </div>
            <p className="mt-0.5 truncate text-sm text-ink-400">
              {t.name}
              {t.auctionDate ? <> · <LocalDate value={t.auctionDate} options={{ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }} /></> : null}
              {t.venue ? ` · ${t.venue}` : ''}
            </p>
          </div>
          <PurseStrip className="ml-auto hidden md:flex" />
        </div>
        <PurseStrip className="mt-4 flex md:hidden" />
        <nav className="no-scrollbar -mb-px mt-5 flex gap-1 overflow-x-auto sm:mt-6" aria-label="Team sections">
          {TABS.map((tab) => {
            const href = base + tab.href
            const active = tab.href === '' ? pathname === base : pathname.startsWith(href)
            return (
              <Link key={tab.href} href={href} className={cn('relative flex shrink-0 items-center gap-2 px-3.5 py-3 text-sm font-medium transition', active ? 'text-white' : 'text-ink-400 hover:text-ink-100')}>
                <tab.icon className="h-4 w-4" />
                {tab.label}
                {tab.href === '/shortlist' && shortlist.size > 0 && <span className="rounded-full bg-gold/20 px-1.5 text-[11px] font-bold text-gold">{shortlist.size}</span>}
                {active && <motion.span layoutId="owner-tab-underline" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-lime-bright" />}
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

/**
 * When a player on this team's shortlist comes up for bidding, an animated banner tells the owners —
 * with the range they planned to buy in and the bid right now — wherever they are in their area.
 */
function ShortlistAlert() {
  const { view, shortlist, ranges, snap } = useOwner()
  const [dismissed, setDismissed] = useState<string | null>(null)
  const cur = snap?.current
  const up = cur && cur.player.status === 'LIVE' && shortlist.has(cur.player.id) && dismissed !== cur.player.id ? cur : null
  const id = up?.player.id
  // A buzz on phones as the player comes up (once per player).
  useEffect(() => {
    if (id) navigator.vibrate?.([120, 60, 120])
  }, [id])
  const t = view.tournament
  const range = id ? ranges[id] : undefined
  const bid = up ? up.currentBid ?? up.basePrice : 0
  const over = !!up && range?.max != null && bid > range.max
  const rangeText = range && (range.min != null || range.max != null)
    ? range.min != null && range.max != null ? `${moneyShort(range.min, t.currency)} – ${moneyShort(range.max, t.currency)}` : range.max != null ? `up to ${moneyShort(range.max, t.currency)}` : `from ${moneyShort(range.min, t.currency)}`
    : null
  return (
    <AnimatePresence>
      {up && (
        <motion.div
          key={up.player.id}
          role="alert"
          initial={{ opacity: 0, y: -40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="sticky top-16 z-20 mx-auto mt-4 max-w-7xl px-4 sm:px-6"
        >
          <div className="relative overflow-hidden rounded-2xl border border-gold/50 bg-ink-900/95 p-4 shadow-[0_20px_60px_-20px_rgba(255,176,32,0.55)] backdrop-blur sm:p-5">
            {/* A slow shine across the banner and a pulsing glow, so it catches the eye. */}
            <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-gold/15 to-transparent" animate={{ x: ['0%', '400%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />
            <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-gold/40" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.6, repeat: Infinity }} />
            <div className="relative flex items-center gap-3 sm:gap-4">
              <motion.span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold sm:h-11 sm:w-11" animate={{ rotate: [0, -12, 12, 0], scale: [1, 1.12, 1] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.8 }}>
                <Star className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
              </motion.span>
              <span className="hidden shrink-0 sm:block"><Avatar src={up.player.photoUrl} name={up.player.name} size={44} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold sm:text-xs">Your shortlisted player is up!</p>
                <p className="truncate font-display text-lg font-bold sm:text-xl">#{up.player.serial} <PlayerName name={up.player.name} url={up.player.profileUrl} /></p>
                <p className="text-sm text-ink-300">
                  {up.currentBid ? 'Bid now' : 'Opening at'} <b className={over ? 'text-rose-hot' : 'text-white'}>{moneyShort(bid, t.currency)}</b>
                  {rangeText && <> · your range <b className="text-gold">{rangeText}</b></>}
                  {over && <span className="ml-1 font-semibold text-rose-hot">· above your range</span>}
                </p>
              </div>
              <a href={`/live/${t.liveToken}`} target="_blank" rel="noopener" className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gold px-4 text-sm font-bold text-ink-950 hover:brightness-110 sm:inline-flex">
                Watch live <ExternalLink className="h-4 w-4" />
              </a>
              <button onClick={() => setDismissed(up.player.id)} className="grid h-9 w-9 shrink-0 place-items-center self-start rounded-lg text-ink-400 hover:bg-white/5 hover:text-white sm:self-center" aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </div>
            <a href={`/live/${t.liveToken}`} target="_blank" rel="noopener" className="relative mt-3 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gold text-sm font-bold text-ink-950 sm:hidden">
              Watch live <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The team's total purse, spent and remaining — live during the auction, on every tab of the owner's area. */
function PurseStrip({ className }: { className?: string }) {
  const { view, team, snap } = useOwner()
  const t = view.tournament
  // The live snapshot moves the moment a player is sold; the team record catches up a moment later.
  const live = snap?.teams.find((x) => x.id === team.id)
  const remaining = live?.purse ?? team.purse
  const spent = t.teamPurse - remaining
  const running = t.status === 'LIVE' || t.status === 'PAUSED'
  const cell = (label: string, value: number, tone?: string) => (
    <div className="min-w-0 flex-1 px-3 py-2 text-center md:flex-none md:px-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">{label}</p>
      <p className={cn('font-display text-lg font-black tabular sm:text-xl', tone)}>{moneyShort(value, t.currency)}</p>
    </div>
  )
  return (
    <div className={cn('items-stretch divide-x divide-white/10 rounded-xl border border-white/10 bg-white/[0.03]', className)} aria-label="Purse">
      {running && (
        <span className="flex items-center px-3" title="Updates live">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-hot" />
        </span>
      )}
      {cell('Total purse', t.teamPurse)}
      {cell('Spent', spent, 'text-gold')}
      {cell('Remaining', remaining, 'text-lime-glow')}
    </div>
  )
}
