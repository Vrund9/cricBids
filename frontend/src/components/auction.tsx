'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Gavel, Maximize2, Minimize2, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { AnimatedNumber, Avatar, Badge, Card } from './ui'
import { money, moneyShort, roleMeta, tintText } from '@/lib/format'
import { useCountdown, type ConnState } from '@/lib/live'
import type { AuctionEvent, PublicPlayer, ScreenDetail, ScreenParts, Snapshot, SnapshotTeam } from '@/lib/types'
import { asLink, asScore, briefValue, splitDetails } from '@/lib/display'
import { QRCodeSVG } from 'qrcode.react'
import { cn } from '@/lib/cn'

export function ConnIndicator({ conn, viewers }: { conn: ConnState; viewers?: number }) {
  const live = conn === 'live'
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold', live ? 'border-white/10 text-ink-200' : 'border-gold/40 bg-gold/10 text-gold')} role="status" aria-live="polite">
      {live ? <Wifi className="h-3.5 w-3.5 text-lime-glow" /> : <WifiOff className="h-3.5 w-3.5" />}
      {live ? (viewers ? `${viewers} watching` : 'Live') : conn === 'offline' ? 'Offline — waiting for network' : conn === 'error' ? 'Link unavailable' : 'Reconnecting…'}
    </span>
  )
}

export function LiveDot({ label = 'LIVE', color = '#ff4d6d' }: { label?: string; color?: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-bold tracking-widest" style={{ background: `${color}22`, color }}>
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full" style={{ background: color }} />
        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
      </span>
      {label}
    </span>
  )
}

/**
 * Hero card for the player currently under the hammer.
 * With `onToggleBig`, hovering the photo shows a button to switch it to a larger size (`big`).
 * It only appears on hover, so the audience never sees it on a projector.
 */
export function PlayerSpotlight({ player, basePrice, currency, size = 'lg', big, onToggleBig, parts, infoOutside }: { player: PublicPlayer; basePrice: number; currency: string; size?: 'md' | 'lg' | 'xl'; big?: boolean; onToggleBig?: () => void; parts?: Partial<Pick<ScreenParts, 'photo' | 'number' | 'badges' | 'basePrice' | 'qr'>>; infoOutside?: boolean }) {
  // The big screen can switch parts of the card off (Settings → Screen display); everything else shows it all.
  const show = { photo: true, number: true, badges: true, basePrice: true, qr: false, ...parts }
  const rm = roleMeta(player.role)
  const px = size === 'xl' ? (big ? 380 : 230) : size === 'lg' ? 180 : 112
  // The organiser's chosen details; older snapshots without them fall back to the usual facts.
  const all = player.details ?? ([
    player.battingStyle && { key: 'battingStyle', label: 'Batting', value: player.battingStyle },
    player.bowlingStyle && player.bowlingStyle !== 'Does not bowl' && { key: 'bowlingStyle', label: 'Bowling', value: player.bowlingStyle },
    player.age && { key: 'age', label: 'Age', value: `${player.age} yrs` },
    player.city && { key: 'city', label: 'City', value: player.city },
  ].filter(Boolean) as ScreenDetail[])
  // Screens with a Player info panel (big screen, projector, control room) keep only the essentials here.
  const details = infoOutside ? splitDetails(all).card : all
  const numberBadge = (inline: boolean) => (
    // Player number, big enough to read from the back of the hall: it's how auctioneers call players.
    <span
      className={cn(
        'flex items-baseline rounded-2xl border-2 border-ink-950 bg-lime-bright font-display font-black leading-none text-on-accent shadow-xl tabular',
        !inline && 'absolute -left-3 -top-3',
        size === 'xl' ? 'px-4 py-2 text-5xl' : size === 'lg' ? 'px-3 py-1.5 text-4xl' : 'px-2.5 py-1 text-2xl',
      )}
      aria-label={`Player number ${player.serial}`}
    >
      <span className={cn('mr-0.5 opacity-60', size === 'xl' ? 'text-3xl' : size === 'lg' ? 'text-2xl' : 'text-base')}>#</span>
      {player.serial}
    </span>
  )
  return (
    <motion.div key={player.id} initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} className={cn('relative flex gap-6', size === 'xl' ? 'flex-col items-center text-center lg:flex-row lg:items-end lg:text-left' : 'flex-col items-center text-center sm:flex-row sm:items-end sm:text-left')}>
      {show.photo && <div className="group relative shrink-0">
        <div className="absolute -inset-3 rounded-[2rem] opacity-60 blur-2xl" style={{ background: rm.color }} />
        <Avatar src={player.photoUrl} name={player.name} size={px} rounded="xl" fit="photo" eager className="relative rounded-[1.75rem] border-2 border-white/10 shadow-2xl" color="#222c41" />
        {onToggleBig && (
          <button
            onClick={onToggleBig}
            className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-xl border border-white/15 bg-ink-950/70 text-ink-200 opacity-0 backdrop-blur transition-opacity hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
            aria-label={big ? 'Normal photo size' : 'Bigger photo'}
            title={big ? 'Normal photo size' : 'Bigger photo'}
          >
            {big ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        )}
        {show.number && numberBadge(false)}
      </div>}
      <div className="min-w-0 pb-2">
        {/* With the photo off, the number sits above the name instead of on the photo. */}
        {show.number && !show.photo && <div className={cn('mb-3 flex', size === 'xl' ? 'justify-center lg:justify-start' : 'justify-center sm:justify-start')}>{numberBadge(true)}</div>}
        {show.badges && (
          <div className={cn('mb-3 flex flex-wrap items-center gap-2', size === 'xl' ? 'justify-center lg:justify-start' : 'justify-center sm:justify-start')}>
            {/* The sheet's own wording ("WK BAT") when it has one; the colour still comes from the standard role. */}
            <Badge color={rm.color}>{player.roleLabel || player.role}</Badge>
            {player.category && <Badge color="#ffb020">Cat {player.category}</Badge>}
          </div>
        )}
        <h2 className={cn('font-display font-extrabold leading-[0.95]', size === 'xl' ? 'text-5xl sm:text-6xl xl:text-7xl' : size === 'lg' ? 'text-4xl sm:text-5xl' : 'line-clamp-2 text-3xl')}>{player.name}</h2>
        {details.length > 0 && <PlayerDetails details={details} size={size} qr={show.qr} />}
        {show.basePrice && (
          <div className={cn('mt-4 inline-flex items-baseline gap-3 rounded-2xl border border-gold/30 bg-gold/10', size === 'xl' ? 'px-5 py-2.5' : 'px-4 py-2')}>
            <span className={cn('font-semibold uppercase tracking-[0.18em] text-gold/80', size === 'xl' ? 'text-xs' : 'text-[10px]')}>Base price</span>
            <span className={cn('font-display font-black leading-none text-gold tabular', size === 'xl' ? 'text-4xl' : size === 'lg' ? 'text-3xl' : 'text-2xl')}>{money(basePrice, currency)}</span>
          </div>
        )}
      </div>
    </motion.div>
  )
}

/**
 * The rest of the player's chosen details — availability, department, dates… — in their own panel beside
 * the bidding, so the player card stays clean. Links are listed separately (PlayerLinks), right below.
 */
export function PlayerInfo({ player, size = 'md', className }: { player: PublicPlayer; size?: 'md' | 'xl'; className?: string }) {
  const info = splitDetails(player.details ?? []).info
  if (!info.length) return null
  const xl = size === 'xl'
  return (
    <Card className={cn('p-5', className)}>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-400">Player info</h3>
      {/* One line per item: the short label on the left, the answer on the right (full text on hover). */}
      <motion.ul key={player.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="divide-y divide-white/5">
        {info.map((d) => (
          <li key={d.key} className={cn('flex items-center justify-between gap-4', xl ? 'py-3' : 'py-2', 'first:pt-0 last:pb-0')}>
            <span className={cn('min-w-0 shrink truncate text-ink-400', xl ? 'text-base' : 'text-sm')} title={d.label}>{d.label}</span>
            <span className={cn('min-w-0 max-w-[60%] truncate text-right font-semibold text-ink-100', xl ? 'text-lg' : 'text-sm')} title={d.value}>{briefValue(d.value)}</span>
          </li>
        ))}
      </motion.ul>
    </Card>
  )
}

/**
 * The player's links (e.g. a CricHeroes profile) in their own section under Player info: large QR codes the
 * audience can scan from their seats, or — if the organiser prefers (Settings → Screen display) — the links.
 */
export function PlayerLinks({ player, qr, size = 'md', className }: { player: PublicPlayer; qr: boolean; size?: 'md' | 'xl'; className?: string }) {
  const links = splitDetails(player.details ?? []).links
  if (!links.length) return null
  const xl = size === 'xl'
  return (
    // QR codes: a compact square box sized to the code, not a full-width panel.
    <Card className={cn(qr ? 'w-fit p-4' : 'p-5', className)}>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-400">{qr ? 'Scan' : 'Links'}</h3>
      <motion.ul key={player.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={qr ? 'flex flex-wrap gap-4' : 'divide-y divide-white/5'}>
        {links.map((d) => {
          const url = asLink(d.value)!
          return qr ? (
            <li key={d.key} className="flex flex-col items-center text-center">
              <span className="rounded-xl bg-white p-2 shadow-[0_0_30px_-10px_rgba(200,255,46,0.45)] ring-2 ring-lime-bright/60">
                <QRCodeSVG value={url} size={xl ? 128 : 96} level="M" />
              </span>
              <span className={cn('mt-2 truncate font-semibold text-ink-100', xl ? 'max-w-[9rem] text-sm' : 'max-w-[7rem] text-xs')} title={d.label}>{d.label}</span>
            </li>
          ) : (
            <li key={d.key} className={cn('flex items-center justify-between gap-4', xl ? 'py-3' : 'py-2', 'first:pt-0 last:pb-0')}>
              <span className={cn('min-w-0 shrink truncate text-ink-400', xl ? 'text-base' : 'text-sm')} title={d.label}>{d.label}</span>
              <a href={url} target="_blank" rel="noopener noreferrer" className={cn('min-w-0 max-w-[65%] truncate text-right font-semibold text-lime-glow hover:underline', xl ? 'text-lg' : 'text-sm')} title={url}>
                {url.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
            </li>
          )
        })}
      </motion.ul>
    </Card>
  )
}

/**
 * The details the organiser picked for the big screen, as tiles: words (batting and bowling type…) on one
 * row and ratings (skill scores, with a bar) on the next, so numbers and text never mix in a row.
 */
function PlayerDetails({ details, size, qr }: { details: ScreenDetail[]; size: 'md' | 'lg' | 'xl'; qr: boolean }) {
  const xl = size === 'xl'
  const shown = details.slice(0, xl ? 10 : 6)
  const scores = shown.filter((d) => asScore(d.value, d.max))
  const words = shown.filter((d) => !asScore(d.value, d.max))
  // Tile headings: large and bright enough to read from the back of the hall.
  const heading = cn('truncate font-bold uppercase tracking-wider text-lime-glow', xl ? 'text-sm' : size === 'lg' ? 'text-xs' : 'text-[11px]')
  const tile = cn('min-w-0 rounded-xl border border-white/10 bg-white/[0.05] text-left', xl ? 'px-3.5 py-2' : size === 'lg' ? 'px-3 py-1.5' : 'px-2.5 py-1.5')
  // Wide cards: each group is a row of tiles that wraps only when they don't fit. Phones: a two-column grid.
  const row = cn('gap-2', size === 'md' ? 'grid grid-cols-2' : cn('flex flex-wrap', xl ? 'justify-center lg:justify-start' : 'justify-center sm:justify-start'))
  return (
    <div className="mt-4 space-y-2">
      {words.length > 0 && (
        <ul className={row}>
          {words.map((d) => {
            const link = asLink(d.value)
            // Long answers (e.g. "Partially — available for 2–3 league matches") get a full-width tile and wrap.
            const long = !link && d.value.length > 28
            // Links: a scannable QR code when the organiser has switched that on, otherwise just the address.
            if (link && qr) {
              return (
                <li key={d.key} className={cn('flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.05] text-left', xl ? 'px-3 py-2.5' : 'px-2.5 py-2')}>
                  <span className="rounded-lg bg-white p-1.5"><QRCodeSVG value={link} size={xl ? 96 : size === 'lg' ? 72 : 56} level="M" /></span>
                  <span className="min-w-0">
                    <span className={cn('block', heading)}>{d.label}</span>
                    <span className={cn('block font-semibold text-ink-100', xl ? 'text-base' : 'text-sm')}>Scan to open</span>
                  </span>
                </li>
              )
            }
            return (
              <li key={d.key} className={cn(tile, long && size === 'md' && 'col-span-2', size !== 'md' && 'max-w-[20rem] flex-none')}>
                <p className={heading} title={d.label}>{d.label}</p>
                <p className={cn('font-semibold text-ink-100', long && size === 'md' ? 'line-clamp-3' : 'truncate', xl ? 'text-lg' : 'text-sm')} title={d.value}>{size !== 'md' ? briefValue(d.value) : d.value}</p>
              </li>
            )
          })}
        </ul>
      )}
      {scores.length > 0 && (
        <ul className={row}>
          {scores.map((d) => {
            const score = asScore(d.value, d.max)!
            return (
              <li key={d.key} className={cn(tile, size !== 'md' && 'min-w-[8rem] max-w-[16rem] flex-1')}>
                <p className={heading} title={d.label}>{d.label}</p>
                <p className={cn('font-display font-black tabular', xl ? 'text-2xl' : 'text-lg')}>
                  {score.n}
                  {/* The scale, readable from a distance: "/5" next to the score. */}
                  <span className={cn('ml-0.5 font-bold text-ink-200', xl ? 'text-lg' : 'text-sm')}>/{score.max}</span>
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-lime-bright" style={{ width: `${(score.n / score.max) * 100}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function BidTimer({ endsAt, skew, total }: { endsAt: string | null; skew: number; total: number }) {
  const left = useCountdown(endsAt, skew)
  if (left === null || !total) return null
  const pct = Math.max(0, Math.min(1, left / total))
  const label = left <= 0 ? 'Going… going…' : left <= total * 0.25 ? 'Going twice' : left <= total * 0.5 ? 'Going once' : `${Math.ceil(left)}s`
  const color = left <= total * 0.25 ? '#ff4d6d' : left <= total * 0.5 ? '#ffb020' : 'var(--color-lime-glow)'
  return (
    <div className="flex items-center gap-3" role="timer" aria-label={label}>
      <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90">
        <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3.5" />
        <circle cx="18" cy="18" r="15" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray="94.2" strokeDashoffset={94.2 * (1 - pct)} style={{ transition: 'stroke-dashoffset 0.2s linear, stroke 0.3s' }} />
      </svg>
      <span className="text-sm font-bold uppercase tracking-wider" style={{ color }}>{label}</span>
    </div>
  )
}

/** The big number. */
export function BidDisplay({ snap, skew, size = 'lg', timer = true }: { snap: Snapshot; skew: number; size?: 'md' | 'lg' | 'xl'; timer?: boolean }) {
  const c = snap.current!
  const cur = snap.tournament.currency
  const leader = snap.teams.find((t) => t.id === c.leadingTeamId)
  const amount = c.currentBid ?? c.basePrice
  const status = c.player.status
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-950/60 p-6">
      {leader && <motion.div key={leader.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(600px 200px at 0% 100%, ${leader.color}33, transparent 70%)` }} />}
      {/* Fixed-height rows: the countdown and leading-team chip only appear once bidding starts, and the card must not grow when they do. */}
      <div className="relative flex min-h-10 items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-ink-400">{c.currentBid === null ? (status === 'LIVE' ? 'Opening at' : status === 'UNSOLD' ? 'No bids' : 'Base') : status === 'SOLD' ? 'Sold for' : 'Current bid'}</p>
        {timer && status === 'LIVE' && c.currentBid !== null && <BidTimer endsAt={c.timerEndsAt} skew={skew} total={snap.tournament.bidTimerSec} />}
      </div>
      <motion.p key={amount} initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} className={cn('relative mt-1 origin-left font-display font-black tabular leading-none', status === 'SOLD' ? 'text-gold' : 'text-white', size === 'xl' ? 'text-7xl sm:text-8xl xl:text-[9rem]' : size === 'lg' ? 'text-6xl sm:text-7xl' : 'text-5xl')}>
        <AnimatedNumber value={amount} format={(n) => money(n, cur)} />
      </motion.p>
      <div className={cn('relative mt-4 flex items-center', size === 'xl' ? 'min-h-14' : 'min-h-[46px]')}>
        <AnimatePresence mode="popLayout">
          {leader ? (
            <motion.div key={leader.id + String(c.currentBid)} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} className="inline-flex items-center gap-3 rounded-2xl py-1.5 pl-1.5 pr-4" style={{ background: `${leader.color}22` }}>
              <Avatar src={leader.logoUrl} name={leader.shortName} size={size === 'xl' ? 44 : 34} rounded="xl" color={leader.color} />
              <span className={cn('font-bold', size === 'xl' ? 'text-2xl' : 'text-lg')} style={{ color: tintText(leader.color) }}>{leader.name}</span>
              {c.bids[0]?.source === 'REMOTE' && <Smartphone className="h-4 w-4 text-ink-300" aria-label="Bid from phone" />}
            </motion.div>
          ) : (
            <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-ink-400">
              {status === 'LIVE' ? 'Waiting for the first bid…' : status === 'UNSOLD' ? 'Went unsold' : ''}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

export function BidHistory({ snap, limit = 8 }: { snap: Snapshot; limit?: number }) {
  const teams = useMemo(() => new Map(snap.teams.map((t) => [t.id, t])), [snap.teams])
  const bids = snap.current?.bids.slice(0, limit) ?? []
  if (!bids.length) return <p className="py-4 text-center text-sm text-ink-400">No bids yet</p>
  // Team logo, name and amount large enough to read across a hall; the newest bid is highlighted in the team colour.
  return (
    <ul className="space-y-1.5">
      <AnimatePresence initial={false}>
        {bids.map((b, i) => {
          const t = teams.get(b.teamId)
          return (
            <motion.li
              key={b.id}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: i === 0 ? 1 : Math.max(0.45, 0.85 - i * 0.08), x: 0 }}
              exit={{ opacity: 0 }}
              className={cn('flex items-center gap-3 rounded-xl px-2.5', i === 0 ? 'border-2 py-2' : 'border border-transparent py-1.5')}
              style={i === 0 ? { background: `${t?.color}26`, borderColor: `${t?.color}88` } : undefined}
            >
              <Avatar src={t?.logoUrl} name={t?.shortName ?? '?'} size={i === 0 ? 40 : 32} rounded="xl" color={t?.color} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-bold', i === 0 ? 'text-base' : 'text-sm')}>{t?.name ?? 'Team'}</p>
                {i === 0 && <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: t?.color && tintText(t.color) }}>Leading</p>}
              </div>
              {b.source === 'REMOTE' && <Smartphone className="h-4 w-4 shrink-0 text-ink-400" aria-label="Bid from phone" />}
              <span className={cn('font-display font-black tabular', i === 0 ? 'text-xl' : 'text-base text-ink-200')}>{money(b.amount, snap.tournament.currency)}</span>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}

export function TeamPurses({ snap, compact, highlightId }: { snap: Snapshot; compact?: boolean; highlightId?: string | null }) {
  const cur = snap.tournament.currency
  return (
    <ul className={cn('grid gap-2', compact ? 'grid-cols-1' : 'sm:grid-cols-2')}>
      {snap.teams.map((t) => {
        const pct = snap.tournament.teamPurse ? (t.purse / snap.tournament.teamPurse) * 100 : 0
        const leading = highlightId === t.id
        return (
          <motion.li key={t.id} animate={{ borderColor: leading ? t.color : 'rgba(255,255,255,0.06)' }} className="rounded-2xl border bg-white/[0.02] p-3">
            <div className="flex items-center gap-3">
              <Avatar src={t.logoUrl} name={t.shortName} size={34} rounded="xl" color={t.color} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.name}</p>
                <p className="text-[11px] text-ink-400">{t.squadSize}/{snap.tournament.maxSquad} players · max bid {moneyShort(t.maxBid, cur)}</p>
              </div>
              <p className="font-mono text-sm font-semibold tabular"><AnimatedNumber value={t.purse} format={(n) => moneyShort(n, cur)} /></p>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/5">
              <motion.div className="h-full rounded-full" style={{ background: t.color }} initial={false} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 80, damping: 20 }} />
            </div>
          </motion.li>
        )
      })}
    </ul>
  )
}

/**
 * Every team's purse at a glance, as small tiles that wrap into a few rows,
 * so the control room and big screen never need scrolling to compare purses.
 */
export function PurseBoard({ snap, highlightId, className, teamHref }: { snap: Snapshot; highlightId?: string | null; className?: string; teamHref?: (teamId: string) => string }) {
  const cur = snap.tournament.currency
  const full = snap.tournament.teamPurse
  return (
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2', className)} aria-label="Team purses">
      {snap.teams.map((t) => {
        const pct = full ? Math.max(0, Math.min(100, (t.purse / full) * 100)) : 0
        const leading = highlightId === t.id
        const href = teamHref?.(t.id)
        // With a link, the tile opens that team's squad in a new tab so the auction keeps running here.
        const Tile = href ? 'a' : 'div'
        return (
          <li
            key={t.id}
            className={cn('relative overflow-hidden rounded-xl border bg-white/[0.03] transition-colors', leading ? 'border-2' : 'border-white/[0.07]', href && 'hover:border-white/25')}
            style={leading ? { borderColor: t.color, background: `color-mix(in oklab, ${t.color} 14%, transparent)` } : undefined}
            title={`${t.name}: ${money(t.purse, cur)} left · ${t.squadSize}/${snap.tournament.maxSquad} players · max bid ${money(t.maxBid, cur)}${href ? ' — open squad in a new tab' : ''}`}
          >
            <Tile {...(href ? { href, target: '_blank', rel: 'noopener' } : {})} className="block px-2.5 py-2">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color }} />
              <span className="min-w-0 flex-1 truncate text-xs font-bold">{t.shortName}</span>
              <span className="text-[10px] text-ink-400 tabular">{t.squadSize}/{snap.tournament.maxSquad}</span>
            </div>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular">
              <AnimatedNumber value={t.purse} format={(n) => moneyShort(n, cur)} />
            </p>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/5">
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: t.color }} />
            </div>
            </Tile>
          </li>
        )
      })}
    </ul>
  )
}

/** The latest sales, newest first. `xl` is the projector size: big enough to read from the back of the hall. */
export function RecentSales({ snap, limit = 6, size = 'md' }: { snap: Snapshot; limit?: number; size?: 'md' | 'xl' }) {
  const teams = useMemo(() => new Map(snap.teams.map((t) => [t.id, t])), [snap.teams])
  const sales = snap.sold.slice(0, limit)
  const xl = size === 'xl'
  if (!sales.length) return <p className={cn('py-4 text-center text-ink-400', xl ? 'text-base' : 'text-sm')}>No buys yet</p>
  return (
    <ul className={xl ? 'space-y-3' : 'space-y-2'}>
      <AnimatePresence initial={false}>
        {sales.map((p) => {
          const t = teams.get(p.soldTeamId!)
          return (
            <motion.li key={p.id} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={cn('flex items-center', xl ? 'gap-4' : 'gap-3')}>
              <Avatar src={p.photoUrl} name={p.name} size={xl ? 48 : 32} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate', xl ? 'text-xl font-semibold' : 'text-sm font-medium')}>{p.name}</p>
                {/* A div, not a p: the team logo is a block element, which a paragraph can't hold. */}
                <div className={cn('flex items-center truncate font-semibold', xl ? 'gap-2 text-base' : 'gap-1.5 text-xs')} style={{ color: t?.color && tintText(t.color) }}>
                  <Avatar src={t?.logoUrl} name={t?.shortName ?? '?'} size={xl ? 22 : 16} rounded="xl" color={t?.color} />
                  <span className="truncate">{t?.name}</span>
                </div>
              </div>
              <span className={cn('shrink-0 font-mono font-semibold text-gold', xl ? 'text-2xl font-bold' : 'text-sm')}>{moneyShort(p.soldPrice, snap.tournament.currency)}</span>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}

// ───────────────────────── SOLD / UNSOLD overlay ─────────────────────────

function Confetti({ color }: { color: string }) {
  const bits = useMemo(
    () => Array.from({ length: 24 }, (_, i) => ({ i, x: (Math.random() - 0.5) * 900, y: -Math.random() * 500 - 100, r: Math.random() * 720 - 360, c: i % 3 === 0 ? '#ffb020' : i % 3 === 1 ? color : '#ffffff', s: 6 + Math.random() * 8 })),
    [color],
  )
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2">
      {bits.map((b) => (
        <motion.span key={b.i} className="absolute block rounded-sm" style={{ width: b.s, height: b.s * 0.5, background: b.c }} initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: b.x, y: [0, b.y, b.y + 700], opacity: [1, 1, 0], rotate: b.r }} transition={{ duration: 2.4, ease: 'easeOut' }} />
      ))}
    </div>
  )
}

/** Full-screen moment when the hammer falls. Triggered by a new SOLD / UNSOLD event. */
/** True when this sale beats every earlier one (the snapshot's top buys always include the record). */
export function isRecordSale(snap: Snapshot, playerId?: string, amount?: number | null) {
  const others = snap.topBuys.filter((p) => p.id !== playerId).map((p) => p.soldPrice ?? 0)
  return (amount ?? 0) > 0 && others.length > 0 && (amount ?? 0) >= Math.max(...others)
}

export function HammerOverlay({ snap, duration = 3200 }: { snap: Snapshot | null; duration?: number }) {
  const [show, setShow] = useState<AuctionEvent | null>(null)
  const lastAt = useRef<number | null>(null)
  // Timer in a ref: any rebroadcast during the overlay re-runs the effect, and clearing the
  // timer in its cleanup used to leave the overlay stuck until someone clicked it.
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (hide.current) clearTimeout(hide.current)
  }, [])
  useEffect(() => {
    const e = snap?.lastEvent
    if (!e) return
    if (lastAt.current === null) {
      lastAt.current = e.at // don't replay the event that was already current when the page opened
      return
    }
    if (e.at === lastAt.current) return
    lastAt.current = e.at
    if (hide.current) clearTimeout(hide.current)
    if (e.type === 'SOLD' || e.type === 'UNSOLD') {
      setShow(e)
      hide.current = setTimeout(() => setShow(null), duration)
    } else setShow(null)
  }, [snap?.lastEvent, duration])

  const record = !!show && !!snap && show.type === 'SOLD' && isRecordSale(snap, show.playerId, show.amount)
  const player = show && snap ? (snap.current && snap.current.player.id === show.playerId ? snap.current.player : snap.sold.find((p) => p.id === show.playerId)) : null
  const team = show?.teamId ? snap?.teams.find((t) => t.id === show.teamId) : null
  const sold = show?.type === 'SOLD'
  const color = team?.color ?? '#ffb020'

  return (
    <AnimatePresence>
      {show && player && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-ink-950/85 p-6 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShow(null)}>
          {sold && <Confetti color={color} />}
          {record && <Confetti color="#ffffff" />}
          <motion.div initial={{ scale: 0.7, opacity: 0, y: 40 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }} className="relative flex flex-col items-center text-center">
            <div className="relative">
              <div className="absolute -inset-6 rounded-[2.5rem] opacity-60 blur-3xl" style={{ background: sold ? color : '#ff4d6d' }} />
              <Avatar src={player.photoUrl} name={player.name} size={220} rounded="xl" fit="photo" eager className="relative rounded-[2rem] border-4 border-white/15" color="#222c41" />
              <motion.div initial={{ scale: 3, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: -10, opacity: 1 }} transition={{ delay: 0.25, type: 'spring', stiffness: 300, damping: 12 }} className={cn('absolute -right-10 -top-6 rounded-2xl border-[5px] bg-ink-950/80 px-5 py-1 font-display text-5xl font-black tracking-widest sm:text-6xl', sold ? 'border-gold text-gold' : 'border-rose-hot text-rose-hot')}>
                {sold ? 'SOLD' : 'UNSOLD'}
              </motion.div>
              {sold && (
                <motion.div initial={{ rotate: -60, x: -40, opacity: 0 }} animate={{ rotate: [-60, 15, 0], x: 0, opacity: 1 }} transition={{ delay: 0.1, duration: 0.5 }} className="absolute -bottom-6 -left-8 grid h-16 w-16 place-items-center rounded-2xl bg-gold-bright text-on-gold shadow-2xl">
                  <Gavel className="h-8 w-8" />
                </motion.div>
              )}
            </div>
            {record && (
              <motion.p initial={{ scale: 0, rotate: -6 }} animate={{ scale: [0, 1.25, 1], rotate: -3 }} transition={{ delay: 0.55, duration: 0.5 }} className="mt-10 rounded-full bg-gold-bright px-5 py-1.5 font-display text-lg font-black uppercase tracking-[0.25em] text-on-gold shadow-[0_0_40px_rgba(255,176,32,0.6)]">
                Record buy
              </motion.p>
            )}
            <h2 className={cn('font-display text-5xl font-extrabold sm:text-6xl', record ? 'mt-4' : 'mt-10')}>{player.name}</h2>
            {sold && team ? (
              <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="mt-5 flex flex-col items-center gap-3">
                <div className="inline-flex items-center gap-3 rounded-2xl py-2 pl-2 pr-5" style={{ background: `${color}2a` }}>
                  <Avatar src={team.logoUrl} name={team.shortName} size={44} rounded="xl" color={color} />
                  <span className="text-2xl font-bold" style={{ color }}>{team.name}</span>
                </div>
                <p className="font-display text-6xl font-black text-gold tabular">{money(show.amount, snap!.tournament.currency)}</p>
              </motion.div>
            ) : (
              <p className="mt-4 text-xl text-ink-300">No team picked this player — they may return in the re-auction round.</p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function teamById(teams: SnapshotTeam[], id?: string | null) {
  return id ? teams.find((t) => t.id === id) : undefined
}
