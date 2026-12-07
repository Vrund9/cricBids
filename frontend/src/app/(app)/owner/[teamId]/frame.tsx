'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, Shield, Star, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, EmptyState, PageLoader, StatusBadge } from '@/components/ui'
import { LocalDate } from '@/components/local-date'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useLiveAuction, type ConnState } from '@/lib/live'
import type { OwnerPlayer, OwnerTeam, OwnerView, Snapshot } from '@/lib/types'
import { cn } from '@/lib/cn'

interface OwnerCtx {
  view: OwnerView
  team: OwnerTeam
  shortlist: Set<string>
  toggle: (p: OwnerPlayer) => void
  snap: Snapshot | null
  conn: ConnState
  viewers: number
}

const Ctx = createContext<OwnerCtx | null>(null)

export function useOwner() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useOwner must be used inside OwnerFrame')
  return ctx
}

const TABS = [
  { href: '', label: 'My team', icon: Shield },
  { href: '/players', label: 'Players', icon: Users },
  { href: '/shortlist', label: 'Shortlist', icon: Star },
]

/** A team owner's area for one team: their squad and analysis, the player list, and their shortlist. */
export function OwnerFrame({ teamId, children }: { teamId: string; children: React.ReactNode }) {
  const [view, setView] = useState<OwnerView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shortlist, setShortlist] = useState<string[]>([])

  const load = useCallback(async () => {
    try {
      const v = await api<OwnerView>(`/owner/teams/${teamId}`)
      setView(v)
      setShortlist(v.shortlist)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [teamId])

  // The public live link keeps purses, sales and the player on the block up to date.
  const { state: snap, conn, viewers } = useLiveAuction({ liveToken: view?.tournament.liveToken })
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
      api<{ shortlist: string[] }>(`/owner/teams/${teamId}/shortlist/${p.id}`, { method: on ? 'PUT' : 'DELETE' })
        .then((r) => setShortlist(r.shortlist))
        .catch((e) => {
          setShortlist((s) => (on ? s.filter((id) => id !== p.id) : [...s, p.id]))
          toast.error((e as Error).message)
        })
      if (on) toast.success(`${p.name} added to your shortlist`)
    },
    [set, teamId],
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
    <Ctx.Provider value={{ view, team, shortlist: set, toggle, snap, conn, viewers }}>
      <Header teamId={teamId} />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</div>
    </Ctx.Provider>
  )
}

function Header({ teamId }: { teamId: string }) {
  const { view, team, shortlist } = useOwner()
  const { user } = useAuth()
  const pathname = usePathname()
  const base = `/owner/${teamId}`
  const t = view.tournament
  return (
    <div className="border-b border-white/5 bg-ink-900/40">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {(user?.ownerTeams ?? 0) > 1 && (
          <Link href="/owner" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> My teams
          </Link>
        )}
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
        </div>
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
