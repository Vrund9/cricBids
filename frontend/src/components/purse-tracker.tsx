'use client'

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Crown, PiggyBank, TrendingUp, Wallet } from 'lucide-react'
import { Avatar, Card } from './ui'
import { money, moneyShort } from '@/lib/format'
import type { OwnerPlayer, Snapshot } from '@/lib/types'
import type { LeagueTeam, SquadTournament } from './team-squad'
import { cn } from '@/lib/cn'

type PurseTeam = LeagueTeam & { squadSize?: number; maxBid?: number }
type Row = PurseTeam & { squadSize: number; spent: number; left: number; best?: OwnerPlayer }
type Sort = 'left' | 'spent' | 'name'

/** Whether a part of the purse bar is wide enough to hold its own label. */
const roomy = (pct: number) => pct >= 16

/**
 * Where every team's money has gone: purse spent and left for the whole league, one bar per team,
 * then a card per team with what they can still do. Live purses come from the auction snapshot.
 */
export function PurseTracker({ tour, teamId, teams, players, snap }: { tour: SquadTournament; teamId: string; teams: PurseTeam[]; players: OwnerPlayer[]; snap: Snapshot | null }) {
  const [sort, setSort] = useState<Sort>('left')
  const cur = tour.currency
  const rows: Row[] = useMemo(() => {
    const sold = players.filter((p) => p.status === 'SOLD')
    return teams.map((t) => {
      const live = snap?.teams.find((x) => x.id === t.id)
      const left = live?.purse ?? t.purse
      const mine = sold.filter((p) => p.soldTeamId === t.id)
      const best = [...mine].sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0))[0]
      return { ...t, left, squadSize: live?.squadSize ?? t.squadSize ?? mine.length, maxBid: live?.maxBid ?? t.maxBid, best, spent: 0 }
    })
  }, [teams, players, snap])
  // Every team starts with the same purse; fall back to the biggest spend + left we can see.
  const full = tour.teamPurse ?? Math.max(...rows.map((r) => r.left), 0)
  rows.forEach((r) => (r.spent = Math.max(0, full - r.left)))

  const sorted = [...rows].sort((a, b) => (sort === 'left' ? b.left - a.left : sort === 'spent' ? b.spent - a.spent : a.name.localeCompare(b.name)))
  const me = rows.find((r) => r.id === teamId)
  const total = full * rows.length
  const spent = rows.reduce((a, r) => a + r.spent, 0)
  const left = total - spent
  const avgLeft = rows.length ? left / rows.length : 0
  const richest = [...rows].sort((a, b) => b.left - a.left)[0]
  const spender = [...rows].sort((a, b) => b.spent - a.spent)[0]
  const myRank = [...rows].sort((a, b) => b.left - a.left).findIndex((r) => r.id === teamId) + 1

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={Wallet} label="Purse per team" value={moneyShort(full, cur)} sub={`${moneyShort(total, cur)} across ${rows.length} teams`} />
        <Tile icon={TrendingUp} label="Spent in the league" value={moneyShort(spent, cur)} tone="text-gold" sub={total ? `${Math.round((spent / total) * 100)}% of all purses` : undefined} />
        <Tile icon={PiggyBank} label="Left in the league" value={moneyShort(left, cur)} tone="text-lime-glow" sub={`about ${moneyShort(Math.round(avgLeft), cur)} per team`} />
        {me && (
          <Tile
            icon={Crown}
            label="Your purse left"
            value={moneyShort(me.left, cur)}
            tone="text-lime-glow"
            highlight
            sub={`#${myRank} of ${rows.length} · ${me.left >= avgLeft ? `${moneyShort(Math.round(me.left - avgLeft), cur)} above` : `${moneyShort(Math.round(avgLeft - me.left), cur)} below`} average`}
          />
        )}
      </dl>

      <Card className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="section-label">Purse by team</h3>
            <p className="mt-1 text-sm text-ink-300">
              {richest && <>Most left: <b className="text-white">{richest.name}</b> ({moneyShort(richest.left, cur)})</>}
              {spender && spender.spent > 0 && <> · Biggest spender: <b className="text-white">{spender.name}</b> ({moneyShort(spender.spent, cur)})</>}
            </p>
          </div>
          <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="radiogroup" aria-label="Sort teams">
            {([['left', 'Most left'], ['spent', 'Most spent'], ['name', 'A–Z']] as [Sort, string][]).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={sort === k} onClick={() => setSort(k)} className={cn('rounded-lg px-2.5 py-1 text-xs font-semibold transition', sort === k ? 'bg-white/10 text-white' : 'text-ink-300 hover:text-white')}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Column headings, so each number says what it is */}
        <div className="mb-2 hidden grid-cols-[12rem_minmax(0,1fr)_6rem_6rem] gap-x-4 px-2 text-[11px] font-bold uppercase tracking-wider text-ink-300 sm:grid">
          <span>Team</span>
          <span>Purse used → left (of {moneyShort(full, cur)})</span>
          <span className="text-right text-gold">Used</span>
          <span className="text-right text-lime-glow">Left</span>
        </div>
        <ul className="space-y-2">
          {sorted.map((r) => {
            const pct = full ? Math.min(100, (r.spent / full) * 100) : 0
            const usedPct = Math.round(pct)
            const mine = r.id === teamId
            return (
              <motion.li layout key={r.id} className={cn('grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-2 sm:grid-cols-[12rem_minmax(0,1fr)_6rem_6rem]', mine && 'bg-lime-glow/[0.06] ring-1 ring-lime-glow/40')}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar src={r.logoUrl} name={r.shortName} size={30} rounded="xl" color={r.color} />
                  <span className="truncate text-[15px] font-semibold">{r.name}</span>
                  {mine && <span className="rounded-full bg-lime-glow/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-lime-glow">You</span>}
                </div>
                {/*
                  Used (team colour) then left (green), 2px apart. Both labels always show: a part too narrow
                  for its label hands it to the other part ("Used 11%" at the start of the green, "Left 8%" at the end of the colour).
                */}
                <div className="col-span-3 flex h-8 gap-0.5 text-xs font-bold sm:col-span-1" title={`${r.name}: used ${money(r.spent, cur)}, ${money(r.left, cur)} left of ${money(full, cur)}`}>
                  {pct > 0 && (
                    <div className="flex h-full shrink-0 items-center justify-between gap-2 overflow-hidden rounded-l-lg px-2.5 text-white transition-[width] duration-700" style={{ width: `${pct}%`, background: r.color, borderTopRightRadius: pct >= 100 ? 8 : 0, borderBottomRightRadius: pct >= 100 ? 8 : 0, textShadow: '0 1px 2px rgb(0 0 0 / 0.55)' }}>
                      {roomy(pct) && <span className="truncate">Used {usedPct}%</span>}
                      {pct < 100 && !roomy(100 - pct) && <span className="whitespace-nowrap">Left {100 - usedPct}%</span>}
                    </div>
                  )}
                  {pct < 100 && (
                    <div className={cn('flex h-full min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden border border-dashed border-lime-glow/35 bg-lime-glow/[0.08] px-2.5', pct > 0 ? 'rounded-r-lg' : 'rounded-lg')}>
                      {!roomy(pct) && <span className="whitespace-nowrap text-ink-100">Used {usedPct}%</span>}
                      {roomy(100 - pct) && <span className="ml-auto truncate text-lime-glow">Left {100 - usedPct}%</span>}
                    </div>
                  )}
                </div>
                <span className="col-start-2 row-start-1 whitespace-nowrap text-right font-display text-base font-black text-gold tabular sm:col-start-auto sm:row-start-auto">
                  <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-ink-300 sm:hidden">Used</span>{moneyShort(r.spent, cur)}
                </span>
                <span className="col-start-3 row-start-1 whitespace-nowrap text-right font-display text-lg font-black text-lime-glow tabular sm:col-start-auto sm:row-start-auto">
                  <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-ink-300 sm:hidden">Left</span>{moneyShort(r.left, cur)}
                </span>
              </motion.li>
            )
          })}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/5 pt-4 text-xs text-ink-300">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-6 rounded-sm bg-gradient-to-r from-sky-400 via-rose-400 to-amber-300" /> <b className="text-ink-100">Used</b> — already spent, in the team’s colour</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-6 rounded-sm border border-dashed border-lime-glow/50 bg-lime-glow/[0.12]" /> <b className="text-ink-100">Left</b> — still in the purse to spend</span>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...sorted].sort((a, b) => Number(b.id === teamId) - Number(a.id === teamId)).map((r) => (
          <TeamPurse key={r.id} r={r} full={full} maxSquad={tour.maxSquad} currency={cur} mine={r.id === teamId} />
        ))}
      </div>
    </div>
  )
}

function Tile({ icon: Icon, label, value, sub, tone, highlight }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub?: string; tone?: string; highlight?: boolean }) {
  return (
    <Card className={cn('p-4', highlight && 'ring-2 ring-lime-glow/40')}>
      <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-300"><Icon className="h-3.5 w-3.5" /> {label}</dt>
      <dd className={cn('mt-1 font-display text-3xl font-black tabular', tone)}>{value}</dd>
      {sub && <dd className="mt-0.5 text-xs text-ink-300">{sub}</dd>}
    </Card>
  )
}

/** One team's purse: a ring of how much is used, and what the money left can still buy. */
function TeamPurse({ r, full, maxSquad, currency, mine }: { r: Row; full: number; maxSquad: number; currency: string; mine: boolean }) {
  const pct = full ? Math.min(100, (r.spent / full) * 100) : 0
  const slots = Math.max(0, maxSquad - r.squadSize)
  const R = 34
  const C = 2 * Math.PI * R
  return (
    <Card className={cn('relative overflow-hidden p-5', mine && 'ring-2 ring-lime-glow/50')}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: r.color }} />
      <div className="flex items-center gap-3">
        <Avatar src={r.logoUrl} name={r.shortName} size={36} rounded="xl" color={r.color} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-semibold">
            {r.name}
            {mine && <span className="rounded-full bg-lime-glow/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-lime-glow">You</span>}
          </p>
          <p className="text-xs text-ink-300">Squad {r.squadSize}/{maxSquad} · {slots ? `${slots} slot${slots > 1 ? 's' : ''} left` : 'full'}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-5">
        <div className="relative h-[88px] w-[88px] shrink-0" title={`${Math.round(pct)}% of the purse used`}>
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
            <circle cx="44" cy="44" r={R} fill="none" stroke="currentColor" strokeWidth="9" className="text-white/[0.08]" />
            {pct > 0 && <circle cx="44" cy="44" r={R} fill="none" stroke={r.color} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-700" />}
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center leading-tight">
            <span><b className="block font-display text-lg font-black tabular">{Math.round(pct)}%</b><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-300">used</span></span>
          </span>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2">
          <Fact label="Left" value={moneyShort(r.left, currency)} tone="text-lime-glow" big />
          <Fact label="Spent" value={moneyShort(r.spent, currency)} tone="text-gold" big />
          <Fact label="Max bid" value={slots && r.maxBid != null ? moneyShort(r.maxBid, currency) : '—'} />
          <Fact label="Per open slot" value={slots ? moneyShort(Math.floor(r.left / slots), currency) : '—'} />
        </dl>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/5 pt-3 text-sm">
        <span className="text-ink-300">Avg per player <b className="text-white tabular">{r.squadSize ? moneyShort(Math.round(r.spent / r.squadSize), currency) : '—'}</b></span>
        {r.best?.soldPrice ? (
          <span className="flex min-w-0 items-center gap-1.5 text-ink-300" title={`Biggest buy: ${r.best.name}`}>
            <Crown className="h-3.5 w-3.5 shrink-0 text-gold" />
            <span className="truncate text-ink-100">{r.best.name}</span>
            <b className="text-gold tabular">{moneyShort(r.best.soldPrice, currency)}</b>
          </span>
        ) : (
          <span className="text-ink-300">No buys yet</span>
        )}
      </div>
    </Card>
  )
}

function Fact({ label, value, tone, big }: { label: string; value: string; tone?: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-300">{label}</dt>
      <dd className={cn('truncate font-display font-black tabular', big ? 'text-xl' : 'text-base text-white', tone)}>{value}</dd>
    </div>
  )
}
