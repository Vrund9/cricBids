'use client'

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { BarChart3, Crown, Gavel, Lock, Search, Sparkles, Star, Trophy, UserCheck, Users, Wallet } from 'lucide-react'
import { BidTimer, ConnIndicator, HammerStamp, LiveDot } from './auction'
import { roleIcon, detailIcon } from './cricket-icons'
import { FieldView, NeedCallout, ROLE_LABEL, ROLES, RoleBalance, normRole, squadNeeds, type Role, type RoleNeed } from './squad'
import { Avatar, Badge, Button, Card, PlayerName } from './ui'
import { asLink, asScore, categoryOf, isCategoryDetail } from '@/lib/display'
import { money, moneyShort, roleMeta, tintText } from '@/lib/format'
import type { ConnState } from '@/lib/live'
import type { OwnerPlayer, ShortlistRange, Snapshot, Team, Tournament } from '@/lib/types'
import { cn } from '@/lib/cn'

export type SquadTournament = Pick<Tournament, 'status' | 'currency' | 'maxSquad' | 'basePrice' | 'categoryBasePrices'> & Partial<Pick<Tournament, 'teamPurse' | 'bidTimerSec'>>
export type SquadTeam = Pick<Team, 'id' | 'name' | 'shortName' | 'color' | 'logoUrl' | 'ownerName' | 'purse'>
/** Any team in the league, for comparisons and other teams' buys. */
export type LeagueTeam = Pick<Team, 'id' | 'name' | 'shortName' | 'color' | 'logoUrl' | 'purse'>

/** Base price that applies to this player at the auction (own → category → tournament). */
export function basePriceOf(p: Pick<OwnerPlayer, 'basePrice' | 'category'>, t: Pick<Tournament, 'basePrice' | 'categoryBasePrices'>) {
  return p.basePrice ?? (p.category ? t.categoryBasePrices?.[p.category] : undefined) ?? t.basePrice
}

/** Team owners can star players they want; the organiser's view leaves these out. */
export interface ShortlistProps {
  shortlist: Set<string>
  onToggle: (p: OwnerPlayer) => void
  /** Planned price ranges, by player id */
  ranges?: Record<string, ShortlistRange>
}

/** The numbers every squad section works from: who's bought, what's needed and what's left to spend. */
export function useSquad(tour: SquadTournament, team: SquadTeam, players: OwnerPlayer[], snap: Snapshot | null) {
  const teamId = team.id
  const live = snap?.teams.find((x) => x.id === teamId)
  const squad = useMemo(() => players.filter((p) => p.status === 'SOLD' && p.soldTeamId === teamId).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)), [players, teamId])
  const pool = useMemo(() => players.filter((p) => p.approved && (p.status === 'AVAILABLE' || p.status === 'UNSOLD' || p.status === 'LIVE')), [players])
  const needs = useMemo(() => squadNeeds(squad, tour.maxSquad), [squad, tour.maxSquad])
  const slots = Math.max(0, tour.maxSquad - squad.length)
  // The live snapshot moves the moment a player is sold; the team record catches up a moment later.
  const purse = live?.purse ?? team.purse
  return {
    squad,
    pool,
    needs,
    open: needs.filter((n) => n.gap > 0),
    spent: squad.reduce((a, p) => a + (p.soldPrice ?? 0), 0),
    slots,
    purse,
    maxBid: live?.maxBid ?? purse,
    squadDone: tour.status === 'COMPLETED' || squad.length >= tour.maxSquad,
  }
}

/**
 * One team's war room: who they've bought, what the squad still needs, and which players
 * left in the pool fill those gaps. The organiser's squad page shows every section on one page;
 * the team owner's area spreads them over tabs.
 */
export function TeamSquad({
  tournament: tour, team, players, snap, conn, viewers, skew = 0, header, shortlist,
}: {
  tournament: SquadTournament
  team: SquadTeam
  /** Every approved player in the tournament, any status */
  players: OwnerPlayer[]
  snap: Snapshot | null
  conn: ConnState
  viewers: number
  skew?: number
  /** Shown above the team card (e.g. a back link) */
  header?: React.ReactNode
  shortlist?: ShortlistProps
}) {
  const s = useSquad(tour, team, players, snap)
  const running = tour.status === 'LIVE' || tour.status === 'PAUSED'

  return (
    <div className="space-y-6">
      {(header || running) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {header ?? <span />}
          {running && <ConnIndicator conn={conn} viewers={viewers} />}
        </div>
      )}
      <TeamBanner team={team} tour={tour} squad={s.squad} spent={s.spent} purse={s.purse} slots={s.slots} maxBid={s.maxBid} />
      <OnTheBlock snap={snap} skew={skew} tour={tour} needs={s.needs} slots={s.slots} maxBid={s.maxBid} shortlist={shortlist} teamId={team.id} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <SquadBalanceCard needs={s.needs} open={s.open} slots={s.slots} purse={s.purse} currency={tour.currency} />
        <StillAvailable pool={s.pool} needs={s.needs} tour={tour} maxBid={s.slots ? s.maxBid : null} shortlist={shortlist} />
      </div>
      <BoughtPlayers squad={s.squad} color={team.color} currency={tour.currency} />
      <FieldCard team={team} squad={s.squad} maxSquad={tour.maxSquad} squadDone={s.squadDone} currency={tour.currency} />
    </div>
  )
}

// ───────────────────────── Sections ─────────────────────────

/** Team name, logo and the four numbers that matter: squad, spent, purse left and the biggest bid allowed now. */
export function TeamBanner({ team, tour, squad, spent, purse, slots, maxBid }: { team: SquadTeam; tour: SquadTournament; squad: OwnerPlayer[]; spent: number; purse: number; slots: number; maxBid: number }) {
  const cur = tour.currency
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:p-6" style={{ background: `linear-gradient(90deg, ${team.color}38, transparent)` }}>
        <Avatar src={team.logoUrl} name={team.shortName} size={68} rounded="xl" color={team.color} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-3xl font-extrabold">{team.name}</h2>
          <p className="text-sm text-ink-300">{team.ownerName ? `Owner: ${team.ownerName} · ` : ''}{team.shortName}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 border-t border-white/5 text-center sm:grid-cols-4">
        <Stat label="Squad" value={`${squad.length}/${tour.maxSquad}`} />
        <Stat label="Spent" value={moneyShort(spent, cur)} tone="text-gold" />
        <Stat label="Purse left" value={moneyShort(purse, cur)} />
        <Stat label={slots ? 'Max bid now' : 'Squad full'} value={slots ? moneyShort(maxBid, cur) : '—'} />
      </dl>
    </Card>
  )
}

/** A rating's bar, as on the auction player card: lime fill for the score out of its scale. */
export function ScoreBar({ n, max, className }: { n: number; max: number; className?: string }) {
  return (
    <span className={cn('block h-1.5 overflow-hidden rounded-full bg-white/10', className)} aria-hidden>
      <span className="block h-full rounded-full bg-lime-bright" style={{ width: `${Math.min(100, (n / max) * 100)}%` }} />
    </span>
  )
}

/** Whether there's a player on the block (or just sold / gone unsold) for OnTheBlock to show. */
export function hasBlockPlayer(snap: Snapshot | null) {
  const s = snap?.current?.player.status
  return s === 'LIVE' || s === 'SOLD' || s === 'UNSOLD'
}

/**
 * The player under the hammer right now, as a full card: photo, number, role, category and their details,
 * with the live bid, who's leading, and what the player would mean for this squad.
 */
export function OnTheBlock({ snap, skew = 0, tour, needs, slots, maxBid, shortlist, className, teamId }: { snap: Snapshot | null; skew?: number; tour: SquadTournament; needs: RoleNeed[]; slots: number; maxBid: number; shortlist?: ShortlistProps; className?: string; /** The viewer's team, so a sale to them is celebrated as theirs */ teamId?: string }) {
  const c = snap?.current
  if (!snap || !c || !hasBlockPlayer(snap)) return null
  const p = c.player
  const cur = tour.currency
  const rm = roleMeta(p.role)
  const RoleIcon = roleIcon(p.role)
  const need = needs.find((n) => n.role === normRole(p.role))
  const leader = snap.teams.find((t) => t.id === c.leadingTeamId)
  const bid = c.currentBid ?? c.basePrice
  const liveNow = p.status === 'LIVE'
  const onList = shortlist?.shortlist.has(p.id)
  const range = shortlist?.ranges?.[p.id]
  // The facts worth reading at a glance; links are left to the big screen's QR codes.
  const facts = (p.details ?? [
    p.battingStyle && { key: 'battingStyle', label: 'Batting', value: p.battingStyle },
    p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' && { key: 'bowlingStyle', label: 'Bowling', value: p.bowlingStyle },
    p.age && { key: 'age', label: 'Age', value: `${p.age} yrs` },
    p.city && { key: 'city', label: 'City', value: p.city },
  ].filter(Boolean) as { key: string; label: string; value: string; max?: number }[]).filter((d) => !asLink(d.value) && !isCategoryDetail(d)).slice(0, 8)
  const category = categoryOf(p)
  const fit = !slots ? { text: 'Your squad is full', tone: 'text-ink-300' } : need?.gap ? { text: `Fills a need · ${need.gap} ${ROLE_LABEL[need.role].toLowerCase()}${need.gap > 1 ? 's' : ''} short`, tone: 'text-lime-glow' } : { text: 'Role already covered', tone: 'text-ink-300' }
  const affordable = !slots ? false : bid <= maxBid

  return (
    <Card className={cn('@container relative overflow-hidden', onList && liveNow && 'ring-2 ring-gold/50', className)}>
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(700px 280px at 0% 0%, ${rm.color}26, transparent 70%)` }} />
      {/* The hammer moment, played over this card when the player is sold or goes unsold. */}
      <HammerStamp snap={snap} myTeamId={teamId} />
      <div className="relative flex flex-wrap items-center gap-3 border-b border-white/5 px-5 py-3">
        <Gavel className="h-5 w-5 text-gold" />
        <h3 className="section-label">{liveNow ? 'On the block now' : p.status === 'SOLD' ? 'Just sold' : 'Just went unsold'}</h3>
        {liveNow && <LiveDot />}
        {onList && <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-bold text-gold"><Star className="h-3 w-3 fill-current" /> On your shortlist</span>}
        {liveNow && c.currentBid !== null && tour.bidTimerSec ? <span className="ml-auto"><BidTimer endsAt={c.timerEndsAt} skew={skew} total={tour.bidTimerSec} /></span> : null}
      </div>
      <div className="relative grid gap-5 p-5 @lg:p-6 @lg:grid-cols-[auto_minmax(0,1fr)] @5xl:grid-cols-[auto_minmax(0,1fr)_minmax(16rem,20rem)]">
        {/* Photo with the player number, as on the big screen */}
        <div className="relative mx-auto w-fit @lg:mx-0">
          <div className="absolute -inset-2 rounded-[1.75rem] opacity-50 blur-2xl" style={{ background: rm.color }} />
          <Avatar src={p.photoUrl} name={p.name} size={168} rounded="xl" className="relative rounded-[1.5rem] border-2 border-white/10 shadow-2xl" color="#222c41" />
          <span className="absolute -left-2.5 -top-2.5 rounded-xl border-2 border-ink-950 bg-lime-bright px-2.5 py-1 font-display text-2xl font-black leading-none text-on-accent shadow-xl tabular">
            <span className="mr-0.5 text-base opacity-60">#</span>{p.serial}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color={rm.color} className="gap-1.5 px-2.5 py-1 text-xs"><RoleIcon className="h-3.5 w-3.5" /> {p.roleLabel || p.role}</Badge>
            {category && <Badge color="#ffb020" className="px-2.5 py-1 text-xs">Category {category}</Badge>}
          </div>
          <h4 className="mt-2 break-words font-display text-3xl font-extrabold leading-tight @2xl:text-4xl"><PlayerName name={p.name} url={p.profileUrl} /></h4>
          <p className={cn('mt-1 text-sm font-semibold', fit.tone)}>{fit.text}</p>
          {facts.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {facts.map((d) => {
                const Icon = detailIcon(d.label)
                // Ratings read as on the auction card: the score out of its scale, with a bar.
                const score = asScore(d.value, d.max)
                return (
                  <li key={d.key} className={cn('flex max-w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2', score && 'min-w-[9.5rem]')}>
                    {Icon && <Icon className="h-4.5 w-4.5 shrink-0 text-lime-glow" />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-300">{d.label}</span>
                      {score ? (
                        <>
                          <span className="block font-display text-base font-black leading-tight text-white tabular">{score.n}<span className="ml-0.5 text-xs font-bold text-ink-200">/{score.max}</span></span>
                          <ScoreBar n={score.n} max={score.max} className="mt-1" />
                        </>
                      ) : (
                        <span className="block break-words text-sm font-semibold text-white">{d.value}</span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* The bid, as a panel of its own on wide screens and a strip under the details on smaller ones */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-ink-950/50 p-4 @lg:col-span-2 @5xl:col-span-1">
          <div>
            <p className="section-label">{c.currentBid === null ? (liveNow ? 'Opening at' : 'No bids') : p.status === 'SOLD' ? 'Sold for' : 'Current bid'}</p>
            <p className={cn('mt-1 font-display text-5xl font-black leading-none tabular', p.status === 'SOLD' ? 'text-gold' : 'text-white')}>{money(bid, cur)}</p>
            {leader ? (
              <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl py-1 pl-1 pr-3" style={{ background: `${leader.color}22` }}>
                <Avatar src={leader.logoUrl} name={leader.shortName} size={28} rounded="xl" color={leader.color} />
                <span className="truncate font-bold" style={{ color: tintText(leader.color) }}>{leader.name}</span>
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink-300">{liveNow ? 'Waiting for the first bid…' : 'Went unsold'}</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-300">Base price</dt>
              <dd className="font-display text-lg font-black text-gold tabular">{moneyShort(c.basePrice, cur)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-300">Your max bid</dt>
              <dd className={cn('font-display text-lg font-black tabular', liveNow && !affordable ? 'text-rose-hot' : 'text-white')}>{slots ? moneyShort(maxBid, cur) : '—'}</dd>
            </div>
            {range && (range.min != null || range.max != null) && (
              <div className="col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wider text-ink-300">Your planned range</dt>
                <dd className={cn('font-semibold', range.max != null && bid > range.max ? 'text-rose-hot' : 'text-gold')}>
                  {range.min != null ? moneyShort(range.min, cur) : 'Any'} – {range.max != null ? moneyShort(range.max, cur) : 'no limit'}
                  {range.max != null && bid > range.max && ' · above your range'}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </Card>
  )
}

/** Role balance against a classic XI, with the gaps that matter and the budget per open slot. */
export function SquadBalanceCard({ needs, open, slots, purse, currency, className }: { needs: RoleNeed[]; open: RoleNeed[]; slots: number; purse: number; currency: string; className?: string }) {
  return (
    <Card className={cn('p-5', className)}>
      <h3 className="mb-4 flex items-center gap-2 section-label"><Sparkles className="h-4 w-4" /> Squad balance</h3>
      <RoleBalance needs={needs} icon={(role, color) => <RoleGlyph role={role} color={color} />} />
      <div className="mt-5 space-y-2">
        {open.length ? open.slice(0, 2).map((n) => <NeedCallout key={n.role} need={n} />) : (
          <p className="rounded-xl border border-lime-glow/30 bg-lime-glow/10 px-3 py-2 text-sm text-lime-glow">Balanced squad — every role is covered.</p>
        )}
      </div>
      {slots > 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-200">
          <Wallet className="h-4 w-4 text-ink-300" /> {slots} slot{slots > 1 ? 's' : ''} left · about <b className="text-white">{moneyShort(Math.floor(purse / slots), currency)}</b> per player
        </p>
      )}
      <p className="mt-4 text-xs text-ink-300">Suggested balance is scaled from a classic XI (1 keeper, 4 batters, 2 all-rounders, 4 bowlers).</p>
    </Card>
  )
}

/** Scouting: the players still in the pool, one role at a time, with what each would cost. */
export function StillAvailable({ pool, needs, tour, maxBid, shortlist }: { pool: OwnerPlayer[]; needs: RoleNeed[]; tour: SquadTournament; maxBid: number | null; shortlist?: ShortlistProps }) {
  const [scout, setScout] = useState<Role | null>(null)
  const activeRole: Role = scout ?? needs.find((n) => n.gap > 0)?.role ?? 'Wicket-keeper'
  return (
    <Card className="p-5">
      <h3 className="mb-3 flex items-center gap-2 section-label"><Search className="h-4 w-4" /> Still available <span className="text-ink-300">({pool.length})</span></h3>
      <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto" role="tablist">
        {ROLES.map((role) => {
          const n = needs.find((x) => x.role === role)!
          const count = pool.filter((p) => normRole(p.role) === role).length
          const Icon = roleIcon(role)
          return (
            <button
              key={role}
              role="tab"
              aria-selected={activeRole === role}
              onClick={() => setScout(role)}
              className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition', activeRole === role ? 'border-white/30 bg-white/10 text-white' : 'border-white/10 text-ink-200 hover:text-white')}
            >
              <Icon className="h-4 w-4" style={{ color: roleMeta(role).color }} />
              {ROLE_LABEL[role]}s <span className="text-ink-300">{count}</span>
              {n.gap > 0 && <span className="rounded-full bg-gold/20 px-1.5 text-xs text-gold">need {n.gap}</span>}
            </button>
          )
        })}
      </div>
      <ScoutList players={pool.filter((p) => normRole(p.role) === activeRole)} t={tour} maxBid={maxBid} currency={tour.currency} shortlist={shortlist} />
    </Card>
  )
}

/**
 * The team's bought players as trading cards, with a count per role.
 * `mine` marks the viewer's own squad (lime frame and "Yours" tags); `tag` labels each card with a rival team.
 */
export function BoughtPlayers({ squad, color, currency, title = 'Bought players', compact, mine, tag, className }: {
  squad: OwnerPlayer[]
  color: string
  currency: string
  title?: React.ReactNode
  compact?: boolean
  mine?: boolean
  tag?: { label: string; color: string }
  className?: string
}) {
  return (
    <Card
      className={cn('overflow-hidden', mine ? 'ring-2 ring-lime-glow/50' : tag && 'border-l-4', className)}
      style={tag && !mine ? { borderLeftColor: color } : undefined}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-4"
        style={{ background: mine ? 'color-mix(in srgb, var(--color-lime-glow) 8%, transparent)' : tag ? `${color}1f` : undefined }}
      >
        <h3 className="section-label flex items-center gap-2">{title} <span className="text-sm font-bold tracking-normal text-ink-300">({squad.length})</span></h3>
        <div className="flex flex-wrap gap-1.5">
          {ROLES.map((role) => {
            const n = squad.filter((p) => normRole(p.role) === role).length
            return n ? <Badge key={role} color={roleMeta(role).color}>{n} {roleMeta(role).short}</Badge> : null
          })}
        </div>
      </div>
      {squad.length ? (
        <ul className={cn('grid gap-3 p-4 sm:p-5', compact ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5')}>
          {squad.map((p, i) => (
            <motion.li key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
              <PlayerCard p={p} color={color} currency={currency} mine={mine} tag={tag} />
            </motion.li>
          ))}
        </ul>
      ) : (
        <p className="p-8 text-center text-sm text-ink-300">{mine ? 'You haven’t bought anyone yet — your players appear here the moment the hammer falls.' : 'No players yet — they’ll appear here the moment the hammer falls.'}</p>
      )}
    </Card>
  )
}

/**
 * Every team's buys side by side, one compact column per team (the viewer's first): photo, name, role and
 * price only, dearest first — a squad board to compare teams at a glance.
 */
export function SquadBoard({ teams, players, myId, currency }: { teams: LeagueTeam[]; players: OwnerPlayer[]; myId: string; currency: string }) {
  const squads = useMemo(
    () =>
      [...teams]
        .sort((a, b) => Number(b.id === myId) - Number(a.id === myId))
        .map((t) => ({ team: t, squad: players.filter((p) => p.status === 'SOLD' && p.soldTeamId === t.id).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)) })),
    [teams, players, myId],
  )
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {squads.map(({ team, squad }) => {
        const mine = team.id === myId
        const spent = squad.reduce((a, p) => a + (p.soldPrice ?? 0), 0)
        return (
          <Card key={team.id} className={cn('overflow-hidden', mine && 'ring-2 ring-lime-glow/50')}>
            <div className="flex items-center gap-2.5 border-b border-white/5 px-4 py-3" style={{ background: mine ? 'color-mix(in srgb, var(--color-lime-glow) 8%, transparent)' : `${team.color}1f`, boxShadow: `inset 3px 0 0 ${team.color}` }}>
              <Avatar src={team.logoUrl} name={team.shortName} size={30} rounded="xl" color={team.color} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-bold">
                  <span className="truncate">{team.name}</span>
                  {mine && <span className="shrink-0 rounded-full bg-lime-glow/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-lime-glow">You</span>}
                </p>
                <p className="text-xs font-semibold text-ink-300 tabular">{squad.length} players · spent {moneyShort(spent, currency)} · {moneyShort(team.purse, currency)} left</p>
              </div>
            </div>
            {squad.length ? (
              <ul className="divide-y divide-white/5">
                {squad.map((p) => {
                  const rm = roleMeta(normRole(p.role))
                  return (
                    <li key={p.id} className="flex items-center gap-2.5 px-4 py-2">
                      <Avatar src={p.photoUrl} name={p.name} size={28} />
                      <PlayerName name={p.name} url={p.profileUrl} className="min-w-0 flex-1 truncate text-sm font-semibold" />
                      <span className="w-10 shrink-0 text-center text-[11px] font-black tracking-wider" style={{ color: tintText(rm.color) }}>{rm.short}</span>
                      <span className="w-14 shrink-0 text-right font-display text-sm font-black text-gold tabular">{p.soldPrice ? moneyShort(p.soldPrice, currency) : 'Free'}</span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-4 py-6 text-center text-sm text-ink-300">No buys yet</p>
            )}
          </Card>
        )
      })}
    </div>
  )
}

/** The squad on a cricket field, unlocked once the squad is complete (or on request). */
export function FieldCard({ team, squad, maxSquad, squadDone, currency }: { team: SquadTeam; squad: OwnerPlayer[]; maxSquad: number; squadDone: boolean; currency: string }) {
  const [preview, setPreview] = useState(false)
  return (
    <Card className="p-5">
      <h3 className="mb-4 section-label">On the field</h3>
      {squadDone || preview ? (
        squad.length ? <FieldView squad={squad} color={team.color} currency={currency} maxSquad={maxSquad} /> : <p className="py-6 text-center text-sm text-ink-300">No players to put on the field.</p>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 py-10 text-center">
          <Lock className="h-6 w-6 text-ink-300" />
          <p className="max-w-sm text-sm text-ink-200">The field view unlocks once {team.shortName} completes their squad ({squad.length}/{maxSquad}) or the auction finishes.</p>
          {squad.length > 0 && <Button size="sm" variant="secondary" onClick={() => setPreview(true)}>Preview current squad</Button>}
        </div>
      )}
    </Card>
  )
}

/** Every other team's buys, one team at a time or all at once — so owners can read their rivals' squads. */
export function LeagueBuys({ teams, players, excludeId, currency }: { teams: LeagueTeam[]; players: OwnerPlayer[]; excludeId?: string; currency: string }) {
  const others = teams.filter((t) => t.id !== excludeId)
  const [pick, setPick] = useState<string | null>(null)
  const squads = useMemo(
    () => others.map((t) => ({ team: t, squad: players.filter((p) => p.status === 'SOLD' && p.soldTeamId === t.id).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)) })),
    [others, players],
  )
  if (!others.length) return null
  const shown = pick ? squads.filter((x) => x.team.id === pick) : squads
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Users className="h-5 w-5 text-ink-300" /> Other teams’ buys</h2>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          <Chip on={!pick} onClick={() => setPick(null)}>All teams</Chip>
          {squads.map(({ team, squad }) => (
            <Chip key={team.id} on={pick === team.id} onClick={() => setPick(team.id)}>
              <span className="h-2 w-2 rounded-full" style={{ background: team.color }} /> {team.shortName} <span className="text-ink-300">{squad.length}</span>
            </Chip>
          ))}
        </div>
      </div>
      {shown.map(({ team, squad }) => (
        <BoughtPlayers
          key={team.id}
          squad={squad}
          color={team.color}
          currency={currency}
          compact
          tag={{ label: team.shortName, color: team.color }}
          title={
            <span className="inline-flex items-center gap-2 normal-case tracking-normal">
              <Avatar src={team.logoUrl} name={team.shortName} size={26} rounded="xl" color={team.color} />
              <span className="text-base font-bold text-white">{team.name}</span>
              <span className="text-sm font-semibold text-ink-300">· spent {moneyShort(squad.reduce((a, p) => a + (p.soldPrice ?? 0), 0), currency)} · {moneyShort(team.purse, currency)} left</span>
            </span>
          }
        />
      ))}
    </section>
  )
}

/** The analytics behind the squad: role balance, spend by role, top buys and how the team stands against the league. */
export function SquadAnalytics({ tour, team, players, snap, teams }: { tour: SquadTournament; team: SquadTeam; players: OwnerPlayer[]; snap: Snapshot | null; teams: (LeagueTeam & { squadSize?: number; maxBid?: number })[] }) {
  const s = useSquad(tour, team, players, snap)
  const cur = tour.currency
  const full = tour.teamPurse ?? s.purse + s.spent
  const avg = s.squad.length ? Math.round(s.spent / s.squad.length) : 0
  const byRole = ROLES.map((role) => {
    const list = s.squad.filter((p) => normRole(p.role) === role)
    return { role, count: list.length, spent: list.reduce((a, p) => a + (p.soldPrice ?? 0), 0) }
  })
  const topRole = Math.max(1, ...byRole.map((r) => r.spent))
  const cats = Object.entries(s.squad.reduce<Record<string, number>>((m, p) => (p.category ? { ...m, [p.category]: (m[p.category] ?? 0) + 1 } : m), {})).sort(([a], [b]) => a.localeCompare(b))
  // League table: purse and squad from the live snapshot when there is one, else the team records.
  const league: LeagueRow[] = teams.map((t) => {
    const live = snap?.teams.find((x) => x.id === t.id)
    const squadSize = live?.squadSize ?? t.squadSize ?? players.filter((p) => p.status === 'SOLD' && p.soldTeamId === t.id).length
    const purse = live?.purse ?? t.purse
    return { ...t, squadSize, purse, spent: full - purse, maxBid: live?.maxBid ?? t.maxBid }
  })

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Squad" value={`${s.squad.length}/${tour.maxSquad}`} />
        <Kpi label="Spent" value={moneyShort(s.spent, cur)} tone="text-gold" sub={full ? `${Math.round((s.spent / full) * 100)}% of purse` : undefined} />
        <Kpi label="Purse left" value={moneyShort(s.purse, cur)} tone="text-lime-glow" />
        <Kpi label="Avg per player" value={avg ? moneyShort(avg, cur) : '—'} />
        <Kpi label="Max bid now" value={s.slots ? moneyShort(s.maxBid, cur) : '—'} />
        <Kpi label="Per open slot" value={s.slots ? moneyShort(Math.floor(s.purse / s.slots), cur) : '—'} sub={s.slots ? `${s.slots} slot${s.slots > 1 ? 's' : ''} left` : 'Squad full'} />
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <SquadBalanceCard needs={s.needs} open={s.open} slots={s.slots} purse={s.purse} currency={cur} />

        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 section-label"><BarChart3 className="h-4 w-4" /> Spend by role</h3>
          <ul className="space-y-3">
            {byRole.map(({ role, count, spent }) => {
              const rm = roleMeta(role)
              return (
                <li key={role}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                    <span className="inline-flex items-center gap-2 font-medium"><RoleGlyph role={role} color={rm.color} /> {ROLE_LABEL[role]}s <span className="text-ink-300">· {count}</span></span>
                    <span className="font-display font-bold tabular">{moneyShort(spent, cur)} <span className="ml-1 text-xs font-semibold text-ink-300">{s.spent ? `${Math.round((spent / s.spent) * 100)}%` : ''}</span></span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/5">
                    <motion.div className="h-full rounded-full" style={{ background: rm.color }} initial={{ width: 0 }} animate={{ width: `${(spent / topRole) * 100}%` }} transition={{ type: 'spring', stiffness: 80, damping: 20 }} />
                  </div>
                </li>
              )
            })}
          </ul>
          {s.spent > 0 && (() => {
            const most = byRole.reduce((a, b) => (b.spent > a.spent ? b : a))
            return (
              <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-ink-200">
                Most of your money went on <b className="text-white">{ROLE_LABEL[most.role]}s</b> — {moneyShort(most.spent, cur)}, {Math.round((most.spent / s.spent) * 100)}% of your spend.
              </p>
            )
          })()}
          {cats.length > 0 && (
            <div className="mt-5 border-t border-white/5 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-300">Category mix</p>
              <div className="flex flex-wrap gap-2">
                {cats.map(([k, n]) => <Badge key={k} color="#ffb020" className="px-2.5 py-1 text-xs">Cat {k} · {n}</Badge>)}
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <TopBuys squad={s.squad} players={players} teams={teams} teamId={team.id} currency={cur} />
        <LeagueStanding rows={league} teamId={team.id} full={full} maxSquad={tour.maxSquad} currency={cur} />
      </div>
    </div>
  )
}

const MEDALS = ['#f5c542', '#c9d1e0', '#d08a4f']

/** The biggest buys — this team's, or the whole league's with whose player each one is. */
function TopBuys({ squad, players, teams, teamId, currency }: { squad: OwnerPlayer[]; players: OwnerPlayer[]; teams: LeagueTeam[]; teamId: string; currency: string }) {
  const [scope, setScope] = useState<'team' | 'league'>('team')
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams])
  const leagueBuys = useMemo(() => players.filter((p) => p.status === 'SOLD' && p.soldPrice).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)), [players])
  const list = (scope === 'team' ? squad.filter((p) => p.soldPrice).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)) : leagueBuys).slice(0, scope === 'team' ? 5 : 8)
  const top = list[0]?.soldPrice ?? 1
  // Where this team's best buy sits in the whole league.
  const myBest = leagueBuys.findIndex((p) => p.soldTeamId === teamId)
  return (
    <Card className="flex flex-col p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 section-label"><Trophy className="h-4 w-4" /> Top buys</h3>
        <Segmented value={scope} onChange={setScope} options={[{ value: 'team', label: 'Your team' }, { value: 'league', label: 'Whole league' }]} />
      </div>
      {list.length ? (
        <ol className="space-y-2">
          {list.map((p, i) => {
            const t = p.soldTeamId ? byId.get(p.soldTeamId) : undefined
            const mine = p.soldTeamId === teamId
            const rm = roleMeta(p.role)
            return (
              <li key={p.id} className={cn('relative overflow-hidden rounded-xl border px-3 py-2.5', i === 0 ? 'border-gold/30 bg-gold/[0.06]' : 'border-white/5 bg-white/[0.02]', scope === 'league' && mine && 'ring-1 ring-lime-glow/40')}>
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-sm font-black" style={i < 3 ? { background: `${MEDALS[i]}26`, color: MEDALS[i] } : undefined}>{i + 1}</span>
                  <Avatar src={p.photoUrl} name={p.name} size={i === 0 ? 48 : 42} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold"><PlayerName name={p.name} url={p.profileUrl} className="truncate" /> {i === 0 && <Crown className="h-4 w-4 shrink-0 text-gold" />}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
                      <span className="inline-flex items-center gap-1" style={{ color: tintText(rm.color) }}><RoleGlyph role={p.role} color={rm.color} size="h-3.5 w-3.5" /> {ROLE_LABEL[normRole(p.role)]}</span>
                      {p.category && <span className="text-gold">Cat {p.category}</span>}
                      {scope === 'league' && t && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: `${t.color}26`, color: tintText(t.color) }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: t.color }} /> {mine ? 'You' : t.shortName}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className={cn('font-display font-black text-gold tabular', i === 0 ? 'text-xl' : 'text-lg')}>{moneyShort(p.soldPrice ?? 0, currency)}</span>
                </div>
                <div className="ml-10 mt-2 h-1 overflow-hidden rounded-full bg-white/5">
                  <motion.div className="h-full rounded-full bg-gold/70" initial={{ width: 0 }} animate={{ width: `${((p.soldPrice ?? 0) / top) * 100}%` }} transition={{ type: 'spring', stiffness: 80, damping: 20 }} />
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="py-6 text-center text-sm text-ink-300">No buys yet.</p>
      )}
      {scope === 'team' && myBest >= 0 && (
        <p className="mt-auto pt-4 text-xs text-ink-300">Your best buy is <b className="text-ink-100">#{myBest + 1}</b> of {leagueBuys.length} in the whole league.</p>
      )}
    </Card>
  )
}

type LeagueRow = LeagueTeam & { squadSize: number; purse: number; spent: number; maxBid?: number }
type StandingSort = 'purse' | 'spent' | 'squad'

/** Every team side by side: purse left, what they've spent, squad filled — sortable, with this team highlighted. */
function LeagueStanding({ rows, teamId, full, maxSquad, currency }: { rows: LeagueRow[]; teamId: string; full: number; maxSquad: number; currency: string }) {
  const [sort, setSort] = useState<StandingSort>('purse')
  const sorted = [...rows].sort((a, b) => (sort === 'purse' ? b.purse - a.purse : sort === 'spent' ? b.spent - a.spent : b.squadSize - a.squadSize || b.purse - a.purse))
  const rank = sorted.findIndex((t) => t.id === teamId) + 1
  const what = { purse: 'most purse left', spent: 'biggest spender', squad: 'most players' }[sort]
  return (
    <Card className="flex flex-col p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 section-label"><Users className="h-4 w-4" /> League standing</h3>
        <Segmented value={sort} onChange={setSort} options={[{ value: 'purse', label: 'Purse left' }, { value: 'spent', label: 'Spent' }, { value: 'squad', label: 'Squad' }]} />
      </div>
      {rank > 0 && (
        <p className="mb-3 rounded-xl border border-lime-glow/25 bg-lime-glow/[0.07] px-3 py-2 text-sm text-ink-100">
          You’re <b className="text-lime-glow">#{rank}</b> of {sorted.length} for {what}.
        </p>
      )}
      <ul className="space-y-2">
        {sorted.map((t, i) => {
          const me = t.id === teamId
          const spentPct = full ? Math.min(100, (t.spent / full) * 100) : 0
          const value = sort === 'purse' ? moneyShort(t.purse, currency) : sort === 'spent' ? moneyShort(t.spent, currency) : `${t.squadSize}/${maxSquad}`
          return (
            <li key={t.id} className={cn('rounded-xl border px-3 py-2.5', me ? 'border-lime-glow/40 bg-lime-glow/[0.06]' : 'border-white/5 bg-white/[0.02]')}>
              <div className="flex items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-sm font-black" style={i < 3 ? { background: `${MEDALS[i]}26`, color: MEDALS[i] } : undefined}>{i + 1}</span>
                <Avatar src={t.logoUrl} name={t.shortName} size={36} rounded="xl" color={t.color} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-[15px] font-semibold">
                    {t.name}
                    {me && <span className="rounded-full bg-lime-glow/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-lime-glow">You</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-ink-300 tabular">
                    {sort !== 'spent' && <span>Spent <b className="text-gold">{moneyShort(t.spent, currency)}</b></span>}
                    {sort !== 'purse' && <span>Left <b className="text-lime-glow">{moneyShort(t.purse, currency)}</b></span>}
                    {sort !== 'squad' && <span>Squad <b className="text-ink-100">{t.squadSize}/{maxSquad}</b></span>}
                    {t.maxBid != null && t.squadSize < maxSquad && <span>Max bid <b className="text-ink-100">{moneyShort(t.maxBid, currency)}</b></span>}
                  </p>
                </div>
                <span className={cn('font-display text-lg font-black tabular', sort === 'purse' ? 'text-lime-glow' : sort === 'spent' ? 'text-gold' : 'text-white')}>{value}</span>
              </div>
              {/* Purse used (team colour) against what's left (faint) */}
              <div className="ml-10 mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/10" title={`Spent ${money(t.spent, currency)} of ${money(full, currency)}`}>
                <motion.div className="h-full" style={{ background: t.color }} initial={{ width: 0 }} animate={{ width: `${spentPct}%` }} transition={{ type: 'spring', stiffness: 80, damping: 20 }} />
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-auto pt-4 text-xs text-ink-300">Bars show how much of the {moneyShort(full, currency)} purse each team has used.</p>
    </Card>
  )
}

/** A role's cricket icon in the role colour. */
function RoleGlyph({ role, color, size = 'h-4 w-4' }: { role: string; color: string; size?: string }) {
  const Icon = roleIcon(role)
  return <Icon className={cn('shrink-0', size)} style={{ color }} />
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn('rounded-lg px-2.5 py-1 text-xs font-semibold transition', value === o.value ? 'bg-white/10 text-white' : 'text-ink-300 hover:text-white')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ───────────────────────── Pieces ─────────────────────────

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition', on ? 'border-white/30 bg-white/10 text-white' : 'border-white/10 text-ink-200 hover:text-white')}>
      {children}
    </button>
  )
}

function Kpi({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: string }) {
  return (
    <Card className="p-4">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-300">{label}</dt>
      <dd className={cn('mt-1 font-display text-2xl font-black tabular', tone)}>{value}</dd>
      {sub && <dd className="mt-0.5 text-xs text-ink-300">{sub}</dd>}
    </Card>
  )
}

/** Trading-card style tile for a bought player: photo up top, role colour strip, price and whose player it is at the foot. */
function PlayerCard({ p, color, currency, mine, tag }: { p: OwnerPlayer; color: string; currency: string; mine?: boolean; tag?: { label: string; color: string } }) {
  const role = normRole(p.role)
  const rm = roleMeta(role)
  const RoleIcon = roleIcon(role)
  const facts = [p.battingStyle, p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' ? p.bowlingStyle : null].filter(Boolean).join(' · ')
  return (
    <div className={cn('group relative h-full overflow-hidden rounded-2xl border bg-white/[0.03] transition hover:-translate-y-0.5', mine ? 'border-lime-glow/30 hover:border-lime-glow/60' : 'border-white/10 hover:border-white/20')}>
      <div className="relative grid place-items-center px-3 pb-3 pt-6" style={{ background: `linear-gradient(160deg, ${color}40, ${rm.color}14 70%, transparent)` }}>
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-black tracking-wider" style={{ background: `${rm.color}26`, color: tintText(rm.color) }}><RoleIcon className="h-3 w-3" /> {rm.short}</span>
        {p.category && <span className="absolute right-2.5 top-2.5 rounded-md bg-gold/15 px-1.5 py-0.5 text-[11px] font-bold text-gold">Cat {p.category}</span>}
        <Avatar src={p.photoUrl} name={p.name} size={84} color={color} className="shadow-xl ring-4 ring-white/10" />
        {p.retained && (
          <span className="absolute bottom-1.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-gold-bright px-2 py-0.5 text-[10px] font-bold text-on-gold">
            <UserCheck className="h-3 w-3" /> Retained
          </span>
        )}
      </div>
      <div className="h-0.5" style={{ background: rm.color }} />
      <div className="p-3 text-center">
        <p className="truncate text-[15px] font-semibold"><PlayerName name={p.name} url={p.profileUrl} title={p.name} /></p>
        <p className="mt-0.5 truncate text-xs text-ink-300">{facts || ROLE_LABEL[role]}</p>
        <p className="mt-2 font-display text-lg font-black text-gold tabular">{p.soldPrice ? money(p.soldPrice, currency) : 'Free'}</p>
        {mine ? (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-lime-glow/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-lime-glow">
            <Star className="h-3 w-3 fill-current" /> Yours
          </span>
        ) : tag ? (
          <span className="mt-2 inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider" style={{ background: `${tag.color}26`, color: tintText(tag.color) }}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: tag.color }} /> {tag.label}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="border-white/5 p-3 [&:not(:last-child)]:border-r">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-300">{label}</dt>
      <dd className={cn('mt-0.5 font-display text-xl font-bold tabular', tone)}>{value}</dd>
    </div>
  )
}

/** Star toggle for a team owner's shortlist. */
export function ShortlistStar({ on, onClick, name, className }: { on: boolean; onClick: () => void; name: string; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from shortlist` : `Shortlist ${name}`}
      title={on ? 'On your shortlist' : 'Add to shortlist'}
      className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg transition hover:bg-white/5', on ? 'text-gold' : 'text-ink-300 hover:text-white', className)}
    >
      <Star className={cn('h-4 w-4', on && 'fill-current')} />
    </button>
  )
}

/** `maxBid` is null once the squad is full: nothing is affordable, so nothing is flagged. */
function ScoutList({ players, t, maxBid, currency, shortlist }: { players: OwnerPlayer[]; t: SquadTournament; maxBid: number | null; currency: string; shortlist?: ShortlistProps }) {
  const [all, setAll] = useState(false)
  // Highest base price first: the closest thing to a quality signal until stats exist.
  const sorted = useMemo(() => [...players].sort((a, b) => basePriceOf(b, t) - basePriceOf(a, t) || (a.category ?? '~').localeCompare(b.category ?? '~') || a.serial - b.serial), [players, t])
  if (!sorted.length) return <p className="py-6 text-center text-sm text-ink-300">Nobody left in the pool for this role.</p>
  const shown = all ? sorted : sorted.slice(0, 8)
  return (
    <>
      <ul className="divide-y divide-white/5">
        {shown.map((p) => {
          const base = basePriceOf(p, t)
          const affordable = maxBid === null || base <= maxBid
          return (
            <li key={p.id} className={cn('flex items-center gap-3 py-2.5', !affordable && 'opacity-60')}>
              <Avatar src={p.photoUrl} name={p.name} size={40} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate text-[15px] font-semibold text-white">
                  <PlayerName name={p.name} url={p.profileUrl} className="truncate" />
                  {p.status === 'LIVE' && <Badge color="#ff4d6d">on the block</Badge>}
                  {p.status === 'UNSOLD' && <span className="text-xs font-semibold text-ink-300">unsold</span>}
                </p>
                <p className="truncate text-[13px] text-ink-300">{[`#${p.serial}`, p.category && `Cat ${p.category}`, p.battingStyle, p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' ? p.bowlingStyle : null].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="text-right">
                <span className="block font-display text-base font-bold tabular">{moneyShort(base, currency)}</span>
                {!affordable && <span className="block text-xs font-semibold text-rose-hot">over budget</span>}
              </span>
              {shortlist && <ShortlistStar on={shortlist.shortlist.has(p.id)} onClick={() => shortlist.onToggle(p)} name={p.name} />}
            </li>
          )
        })}
      </ul>
      {sorted.length > 8 && (
        <button className="mt-3 text-sm font-semibold text-lime-glow hover:underline" onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show all ${sorted.length}`}
        </button>
      )}
    </>
  )
}
