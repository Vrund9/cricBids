'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Gavel, Maximize2, Minimize2, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { AnimatedNumber, Avatar, Badge, Card } from './ui'
import { money, moneyShort, roleMeta, tintText } from '@/lib/format'
import { useCountdown, type ConnState } from '@/lib/live'
import type { AuctionEvent, PublicPlayer, ScreenDetail, ScreenParts, Snapshot, SnapshotTeam } from '@/lib/types'
import { asLink, asScore, briefValue, isCategoryDetail, splitDetails } from '@/lib/display'
import { detailIcon, roleIcon } from './cricket-icons'
import { QRCodeSVG } from 'qrcode.react'
import { cn } from '@/lib/cn'

export function ConnIndicator({ conn, viewers, big }: { conn: ConnState; viewers?: number; /** Larger, for the projector header */ big?: boolean }) {
  const live = conn === 'live'
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full border font-semibold', big ? 'px-4 py-1.5 text-base' : 'px-3 py-1 text-xs', live ? 'border-white/10 text-ink-200' : 'border-gold/40 bg-gold/10 text-gold')} role="status" aria-live="polite">
      {live ? <Wifi className={cn('text-lime-glow', big ? 'h-5 w-5' : 'h-3.5 w-3.5')} /> : <WifiOff className={big ? 'h-5 w-5' : 'h-3.5 w-3.5'} />}
      {live ? (viewers ? `${viewers} watching` : 'Live') : conn === 'offline' ? 'Offline — waiting for network' : conn === 'error' ? 'Link unavailable' : 'Reconnecting…'}
    </span>
  )
}

export function LiveDot({ label = 'LIVE', color = '#ff4d6d', big }: { label?: string; color?: string; big?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full font-bold tracking-widest', big ? 'px-4 py-1.5 text-base' : 'px-2.5 py-1 text-xs')} style={{ background: `${color}22`, color }}>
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
 * With `priceOutside`, the base price is left to the bid card (BidDisplay `showBase`).
 * `fillPhoto` makes the photo fill the card's height, in pure CSS: it never adds to the card's own height, so the
 * card's size comes from the text and the column beside it, and the photo just follows (no measuring, no loops).
 * The `xl` size lays itself out from its card's width, so the card must be an `@container`.
 */
export function PlayerSpotlight({ player, basePrice, currency, size = 'lg', big, onToggleBig, parts, infoOutside, priceOutside, fillPhoto }: { player: PublicPlayer; basePrice: number; currency: string; size?: 'md' | 'lg' | 'xl'; big?: boolean; onToggleBig?: () => void; parts?: Partial<Pick<ScreenParts, 'photo' | 'number' | 'badges' | 'basePrice' | 'qr'>>; infoOutside?: boolean; priceOutside?: boolean; /** Wide cards stretched to a column: the photo fills the card's height (the card must be a flex column) */ fillPhoto?: boolean }) {
  // The big screen can switch parts of the card off (Settings → Screen display); everything else shows it all.
  const show = { photo: true, number: true, badges: true, basePrice: true, qr: false, ...parts }
  const rm = roleMeta(player.role)
  const px = size === 'xl' ? (big ? 320 : 230) : size === 'lg' ? 180 : 112
  const RoleIcon = roleIcon(player.role)
  // The organiser's chosen details; older snapshots without them fall back to the usual facts.
  const all = player.details ?? ([
    player.battingStyle && { key: 'battingStyle', label: 'Batting', value: player.battingStyle },
    player.bowlingStyle && player.bowlingStyle !== 'Does not bowl' && { key: 'bowlingStyle', label: 'Bowling', value: player.bowlingStyle },
    player.age && { key: 'age', label: 'Age', value: `${player.age} yrs` },
    player.city && { key: 'city', label: 'City', value: player.city },
  ].filter(Boolean) as ScreenDetail[])
  // Screens with a Player info panel (big screen, projector, control room) keep only the essentials here.
  // The category is never a detail: it has its own badge in the corner.
  const split = splitDetails(all)
  const details = infoOutside ? split.card : all.filter((d) => !isCategoryDetail(d))
  const category = player.category || split.category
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
    <motion.div key={player.id} initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} className={cn('relative flex gap-6', fillPhoto && 'min-h-0 flex-1', size === 'xl' ? 'flex-col items-center text-center @xl:flex-row @xl:items-center @xl:text-left' : 'flex-col items-center text-center sm:flex-row sm:items-end sm:text-left')}>
      {/* Category, labelled, fixed in the card's top-right corner so the hall can read it at a glance. The xl card
          uses a one-line badge and keeps the text clear of it (pt below), so it never squeezes the name. */}
      {show.badges && category && (size === 'xl' ? (
        <span className="absolute right-0 top-0 z-10 inline-flex items-baseline gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-2 text-gold shadow-lg backdrop-blur">
          <span className="text-sm font-bold uppercase tracking-[0.18em] text-gold/80">Category</span>
          <span className="font-display text-4xl font-black leading-none">{category}</span>
        </span>
      ) : (
        <div className="absolute right-0 top-0 z-10 hidden flex-col items-center rounded-2xl border border-gold/40 bg-gold/10 px-2.5 py-1.5 leading-none text-gold sm:flex">
          <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-gold/80">Category</span>
          <span className="mt-1 font-display text-2xl font-black">{category}</span>
        </div>
      ))}
      {show.photo && <div className={cn('group relative shrink-0', fillPhoto && cn('aspect-square w-[min(280px,80%)] @xl:h-full @xl:min-h-[260px] @xl:w-auto @xl:max-w-[44%]', big ? '@xl:max-h-[min(42cqw,640px)]' : '@xl:max-h-[min(42cqw,560px)]'))}>
        <div className="absolute -inset-3 rounded-[2rem] opacity-60 blur-2xl" style={{ background: rm.color }} />
        {fillPhoto ? (
          // A square frame as tall as the card, the photo cropped to fill it. Absolutely placed, so it never props the card open.
          <Avatar src={player.photoUrl} name={player.name} size={360} rounded="xl" eager className="absolute inset-0 !h-full !w-full !min-w-0 !max-w-none rounded-[1.75rem] border-2 border-white/10 shadow-2xl" color="#222c41" />
        ) : (
          <Avatar src={player.photoUrl} name={player.name} size={px} rounded="xl" eager className="relative rounded-[1.75rem] border-2 border-white/10 shadow-2xl" color="#222c41" />
        )}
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
      <div className={cn('min-w-0 pb-2', size === 'xl' ? cn('w-full @xl:flex-1', show.badges && category && 'pt-16') : show.badges && category && 'sm:pr-16')}>
        {/* With the photo off, the number sits above the name instead of on the photo. */}
        {show.number && !show.photo && <div className={cn('mb-3 flex', size === 'xl' ? 'justify-center lg:justify-start' : 'justify-center sm:justify-start')}>{numberBadge(true)}</div>}
        {show.badges && (
          <div className={cn('mb-3 flex flex-wrap items-center gap-2', size === 'xl' ? 'justify-center @xl:justify-start' : 'justify-center sm:justify-start')}>
            {/* The sheet's own wording ("WK BAT") when it has one; the colour and icon still come from the standard role. */}
            <Badge color={rm.color} className={size === 'xl' ? 'gap-2 px-3.5 py-1.5 text-base' : undefined}>
              <RoleIcon className={size === 'xl' ? 'h-5 w-5' : 'h-3 w-3'} />
              {player.roleLabel || player.role}
            </Badge>
            {/* Phones: the category sits here, beside the role, instead of in the corner over the photo. */}
            {size !== 'xl' && category && <Badge color="#ffb020" className="sm:hidden">Category {category}</Badge>}
          </div>
        )}
        {/* Line height after the size: a font-size class would otherwise replace it. */}
        <h2 className={cn('font-display font-extrabold break-words', size === 'xl' ? 'text-[clamp(2.5rem,9.5cqw,4.75rem)]' : size === 'lg' ? 'text-4xl sm:text-5xl' : 'line-clamp-2 text-3xl', 'leading-[0.95]')}>{player.name}</h2>
        {details.length > 0 && <PlayerDetails details={details} size={size} qr={show.qr} />}
        {show.basePrice && !priceOutside && (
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
export function PlayerInfo({ player, size = 'md', className, tiles }: { player: PublicPlayer; size?: 'md' | 'xl'; className?: string; /** A row of tiles, for a wide panel */ tiles?: boolean }) {
  const info = splitDetails(player.details ?? []).info
  if (!info.length) return null
  const xl = size === 'xl'
  if (tiles) {
    return (
      <Card className={cn(xl ? 'px-5 py-4' : 'p-5', className)}>
        <h3 className={cn('section-label', xl ? 'mb-3' : 'mb-4')}>Player info</h3>
        <motion.ul key={player.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={xl ? 'flex flex-wrap gap-3' : 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3'}>
          {info.map((d) => {
            const Icon = detailIcon(d.label)
            return (
              // Each tile is as wide as its text, so the whole answer shows; a very long one wraps.
              // Phones: two tiles a row, without the icon, so ten details don't make a page-long list.
              <li key={d.key} className={cn('flex min-w-0 max-w-full items-center rounded-xl border border-white/10 bg-white/[0.04]', xl ? 'gap-3 px-3.5 py-2.5' : 'gap-3 px-3 py-2 sm:px-3.5 sm:py-2.5')}>
                {Icon && <span className={cn('shrink-0 place-items-center rounded-lg bg-lime-glow/10 text-lime-glow', xl ? 'grid h-11 w-11' : 'hidden h-10 w-10 sm:grid')}><Icon className={xl ? 'h-6 w-6' : 'h-5 w-5'} /></span>}
                <span className="min-w-0">
                  <span className={cn('block font-semibold uppercase leading-tight tracking-wider text-ink-200', xl ? 'text-[15px]' : 'text-xs sm:text-sm')}>{d.label}</span>
                  <span className={cn('mt-0.5 block break-words font-bold text-white', xl ? 'text-2xl' : 'text-sm sm:text-base')}>{d.value}</span>
                </span>
              </li>
            )
          })}
        </motion.ul>
      </Card>
    )
  }
  return (
    <Card className={cn('p-5', className)}>
      <h3 className="mb-3 section-label">Player info</h3>
      {/* One line per item: the short label on the left, the answer on the right (full text on hover). */}
      <motion.ul key={player.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="divide-y divide-white/5">
        {info.map((d) => (
          <li key={d.key} className={cn('flex items-center justify-between gap-4', xl ? 'py-3' : 'py-2', 'first:pt-0 last:pb-0')}>
            <span className={cn('min-w-0 shrink truncate text-ink-300', xl ? 'text-lg' : 'text-sm')} title={d.label}>{d.label}</span>
            <span className={cn('min-w-0 max-w-[60%] truncate text-right font-semibold text-white', xl ? 'text-xl' : 'text-sm')} title={d.value}>{briefValue(d.value)}</span>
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
    // On the projector, plain links sit in one slim row (heading beside them) to leave the height to the player card.
    <Card className={cn(qr ? 'w-fit p-4' : xl ? 'flex items-center gap-6 px-5 py-3.5' : 'p-5', className)}>
      <h3 className={cn('section-label', !(xl && !qr) && 'mb-3')}>{qr ? 'Scan' : 'Links'}</h3>
      <motion.ul key={player.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={qr ? 'flex flex-wrap gap-4' : cn('divide-y divide-white/5', xl && 'min-w-0 flex-1')}>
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
            // Phones: the label over the link, so the address gets the full width.
            <li key={d.key} className={cn('flex justify-between first:pt-0 last:pb-0', xl ? 'items-center gap-4 py-1.5' : 'flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:gap-4')}>
              <span className={cn('min-w-0 shrink truncate', xl ? 'text-lg font-semibold text-ink-200' : 'text-sm text-ink-400')} title={d.label}>{d.label}</span>
              <a href={url} target="_blank" rel="noopener noreferrer" className={cn('min-w-0 truncate font-semibold text-lime-glow hover:underline', xl ? 'max-w-[65%] text-right text-xl' : 'max-w-full text-sm sm:max-w-[65%] sm:text-right')} title={url}>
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
  const heading = cn('flex min-w-0 items-center gap-1.5 font-bold uppercase leading-tight tracking-wider text-lime-glow', xl ? 'text-lg' : size === 'lg' ? 'text-xs' : 'text-[11px]')
  // A cricket icon in front of the heading: a bat for batting, a ball for bowling…
  const label = (d: ScreenDetail) => {
    const Icon = detailIcon(d.label)
    // Phones and the projector: the heading wraps instead of "BOWLING S…"; the mid-size card keeps one line.
    return <>{Icon && <Icon className={cn('shrink-0', xl ? 'h-5 w-5' : 'h-3.5 w-3.5')} />}<span className={size === 'lg' ? 'truncate' : 'min-w-0 break-words'}>{d.label}</span></>
  }
  const tile = cn('min-w-0 rounded-xl border border-white/10 bg-white/[0.05] text-left', xl ? 'px-4 py-3' : size === 'lg' ? 'px-3 py-1.5' : 'px-2.5 py-1.5')
  // Wide cards: each group is a row of tiles that wraps only when they don't fit (11rem keeps three skills in a row
  // beside the big projector photo; auto-fit lets two tiles share the row's width). Phones: a two-column grid.
  const row = cn('gap-2', size === 'md' ? 'grid grid-cols-2' : xl ? 'grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2.5' : 'flex flex-wrap justify-center sm:justify-start')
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
                    <span className={heading}>{label(d)}</span>
                    <span className={cn('block font-semibold text-ink-100', xl ? 'text-base' : 'text-sm')}>Scan to open</span>
                  </span>
                </li>
              )
            }
            return (
              <li key={d.key} className={cn(tile, long && size === 'md' && 'col-span-2', size === 'lg' && 'max-w-[20rem] flex-none')}>
                <p className={heading} title={d.label}>{label(d)}</p>
                <p className={cn('font-semibold text-white', size === 'md' ? (long ? 'line-clamp-3 break-words' : 'break-words') : 'truncate', xl ? 'text-2xl' : 'text-sm')} title={d.value}>{size !== 'md' ? briefValue(d.value) : d.value}</p>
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
              <li key={d.key} className={cn(tile, size === 'lg' && 'min-w-[8rem] max-w-[16rem] flex-1')}>
                <p className={heading} title={d.label}>{label(d)}</p>
                <p className={cn('font-display font-black tabular', xl ? 'text-3xl' : 'text-lg')}>
                  {score.n}
                  {/* The scale, readable from a distance: "/5" next to the score. */}
                  <span className={cn('ml-0.5 font-bold text-ink-200', xl ? 'text-lg' : 'text-sm')}>/{score.max}</span>
                </p>
                <div className={cn('mt-1 overflow-hidden rounded-full bg-white/10', xl ? 'h-2' : 'h-1.5')}>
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

/**
 * The big number, always sized to the card's width so any amount fits whole. `fill` stretches the card to its
 * row's height (beside the player card); `showBase` adds the player's base price at the foot.
 */
export function BidDisplay({ snap, skew, size = 'lg', timer = true, showBase, fill }: { snap: Snapshot; skew: number; size?: 'md' | 'lg' | 'xl'; timer?: boolean; showBase?: boolean; fill?: boolean }) {
  const c = snap.current!
  const cur = snap.tournament.currency
  const leader = snap.teams.find((t) => t.id === c.leadingTeamId)
  const amount = c.currentBid ?? c.basePrice
  const status = c.player.status
  // Narrower per character as the amount grows ("₹4,000" vs "₹12,50,000"), capped for short amounts.
  // Sized to the card's width, so any amount fits whole ("₹12,50,000", "100,000 pts"); short amounts stop at the
  // size's own maximum.
  const cap = fill ? (size === 'xl' ? '8.5rem' : '6rem') : size === 'xl' ? '9rem' : size === 'lg' ? '4.5rem' : '3rem'
  // ~180/chars cqw fills about 90% of the width at the display font's digit width.
  const fluidSize = { fontSize: `min(${cap}, ${(180 / money(amount, cur).length).toFixed(1)}cqw)` }
  return (
    <div className={cn('@container relative overflow-hidden rounded-3xl border border-white/10 bg-ink-950/60 p-6', fill && 'flex h-full flex-col')}>
      {leader && <motion.div key={leader.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(600px 200px at 0% 100%, ${leader.color}33, transparent 70%)` }} />}
      {/* Fixed-height rows: the countdown and leading-team chip only appear once bidding starts, and the card must not grow when they do. */}
      <div className="relative flex min-h-10 items-center justify-between gap-3">
        <p className={cn('section-label', size === 'xl' && 'text-base')}>{c.currentBid === null ? (status === 'LIVE' ? 'Opening at' : status === 'UNSOLD' ? 'No bids' : 'Base') : status === 'SOLD' ? 'Sold for' : 'Current bid'}</p>
        {timer && status === 'LIVE' && c.currentBid !== null && <BidTimer endsAt={c.timerEndsAt} skew={skew} total={snap.tournament.bidTimerSec} />}
      </div>
      <motion.p key={amount} initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} style={fluidSize} className={cn('relative origin-left whitespace-nowrap font-display font-black tabular leading-none', fill ? 'my-auto py-4' : 'mt-1', status === 'SOLD' ? 'text-gold' : 'text-white')}>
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
            <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={size === 'xl' ? 'text-2xl font-semibold text-ink-300' : 'text-ink-400'}>
              {status === 'LIVE' ? 'Waiting for the first bid…' : status === 'UNSOLD' ? 'Went unsold' : ''}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      {showBase && (
        <div className={cn('relative mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3')}>
          <span className={cn('min-w-0 font-bold uppercase tracking-[0.18em] text-gold/85', size === 'xl' ? 'text-lg' : 'text-xs')}>Base price</span>
          {/* One line, shrinking for a long amount in a narrow card instead of wrapping "100,000 / pts". */}
          <span className={cn('shrink-0 whitespace-nowrap font-display font-black leading-none text-gold tabular', size === 'xl' ? 'text-[min(2.25rem,9cqw)]' : 'text-[min(1.5rem,7cqw)]')}>{money(c.basePrice, cur)}</span>
        </div>
      )}
    </div>
  )
}

export function BidHistory({ snap, limit = 8, size = 'md' }: { snap: Snapshot; limit?: number; size?: 'md' | 'xl' }) {
  const xl = size === 'xl'
  const teams = useMemo(() => new Map(snap.teams.map((t) => [t.id, t])), [snap.teams])
  const bids = snap.current?.bids.slice(0, limit) ?? []
  if (!bids.length) return <p className={cn('py-4 text-center text-ink-300', xl ? 'text-lg' : 'text-sm')}>No bids yet</p>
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
              <Avatar src={t?.logoUrl} name={t?.shortName ?? '?'} size={xl ? (i === 0 ? 52 : 40) : i === 0 ? 40 : 32} rounded="xl" color={t?.color} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-bold', xl ? (i === 0 ? 'text-2xl' : 'text-xl') : i === 0 ? 'text-base' : 'text-sm')}>{t?.name ?? 'Team'}</p>
                {i === 0 && <p className={cn('font-semibold uppercase tracking-wider', xl ? 'text-sm' : 'text-[11px]')} style={{ color: t?.color && tintText(t.color) }}>Leading</p>}
              </div>
              {b.source === 'REMOTE' && <Smartphone className="h-4 w-4 shrink-0 text-ink-400" aria-label="Bid from phone" />}
              <span className={cn('font-display font-black tabular', xl ? (i === 0 ? 'text-3xl' : 'text-2xl text-ink-200') : i === 0 ? 'text-xl' : 'text-base text-ink-200')}>{money(b.amount, snap.tournament.currency)}</span>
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
 * Every team's purse at a glance, as tiles that wrap into a few rows, so the control room and big screen never
 * need scrolling to compare purses. `xl` (the live screens) shows each team's logo and name, the purse left in
 * large type, the squad filled and the max bid, with a bar of the purse still left.
 */
export function PurseBoard({ snap, highlightId, className, teamHref, size = 'md' }: { snap: Snapshot; highlightId?: string | null; className?: string; teamHref?: (teamId: string) => string; size?: 'md' | 'xl' }) {
  const cur = snap.tournament.currency
  const full = snap.tournament.teamPurse
  const xl = size === 'xl'
  return (
    <ul className={cn('grid gap-2', xl ? 'grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3' : 'grid-cols-[repeat(auto-fill,minmax(132px,1fr))]', className)} aria-label="Team purses">
      {snap.teams.map((t) => {
        const pct = full ? Math.max(0, Math.min(100, (t.purse / full) * 100)) : 0
        const leading = highlightId === t.id
        const href = teamHref?.(t.id)
        const done = t.squadSize >= snap.tournament.maxSquad
        // With a link, the tile opens that team's squad in a new tab so the auction keeps running here.
        const Tile = href ? 'a' : 'div'
        return (
          <li
            key={t.id}
            className={cn('relative overflow-hidden border bg-white/[0.03] transition-colors', xl ? 'rounded-2xl' : 'rounded-xl', leading ? 'border-2' : 'border-white/[0.07]', href && 'hover:border-white/25')}
            style={leading ? { borderColor: t.color, background: `color-mix(in oklab, ${t.color} 14%, transparent)` } : undefined}
            title={`${t.name}: ${money(t.purse, cur)} left · ${t.squadSize}/${snap.tournament.maxSquad} players · max bid ${money(t.maxBid, cur)}${href ? ' — open squad in a new tab' : ''}`}
          >
            {xl ? (
              // A container, so a narrow card (normal view) drops the word "players" and keeps the max bid whole.
              <div className="@container px-4 py-3">
                <div className="pointer-events-none absolute inset-y-0 left-0 w-1" style={{ background: t.color }} />
                <div className="flex items-center gap-3">
                  <Avatar src={t.logoUrl} name={t.shortName} size={40} rounded="xl" color={t.color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-bold leading-tight">{t.name}</p>
                    <p className="truncate text-[15px] font-semibold text-ink-300 tabular">
                      {t.squadSize}/{snap.tournament.maxSquad}<span className="hidden @[16rem]:inline"> players</span>
                      {done ? ' · full' : <> · max <b className="text-white">{moneyShort(t.maxBid, cur)}</b></>}
                    </p>
                  </div>
                  {leading && <span className="rounded-full px-2 py-0.5 text-[11px] font-black uppercase tracking-wider" style={{ background: `${t.color}33`, color: tintText(t.color) }}>Leading</span>}
                </div>
                <p className="mt-2.5 font-display text-[2rem] font-black leading-none text-lime-glow tabular">
                  <AnimatedNumber value={t.purse} format={(n) => moneyShort(n, cur)} />
                  <span className="ml-1.5 text-base font-bold uppercase tracking-wider text-ink-300">left</span>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: t.color }} />
                </div>
              </div>
            ) : (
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
            )}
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
    <ul className={xl ? 'space-y-4' : 'space-y-2'}>
      <AnimatePresence initial={false}>
        {sales.map((p) => {
          const t = teams.get(p.soldTeamId!)
          return (
            <motion.li key={p.id} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={cn('flex min-w-0 items-center', xl ? 'gap-4' : 'gap-3')}>
              <Avatar src={p.photoUrl} name={p.name} size={xl ? 60 : 36} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-semibold leading-tight', xl ? 'text-2xl' : 'text-sm')}>{p.name}</p>
                {/* A div, not a p: the team logo is a block element, which a paragraph can't hold. The logo keeps its
                    size and the name shrinks (with an ellipsis), so a long team name never spills out of the row. */}
                <div className={cn('mt-1 flex min-w-0 items-center font-semibold leading-none', xl ? 'gap-2 text-lg' : 'gap-1.5 text-xs')} style={{ color: t?.color && tintText(t.color) }}>
                  <Avatar src={t?.logoUrl} name={t?.shortName ?? '?'} size={xl ? 26 : 16} color={t?.color} className="shrink-0" />
                  <span className="min-w-0 truncate py-0.5">{t?.name}</span>
                </div>
              </div>
              <span className={cn('shrink-0 font-display font-black text-gold tabular', xl ? 'text-3xl' : 'text-sm')}>{moneyShort(p.soldPrice, snap.tournament.currency)}</span>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}

// ───────────────────────── SOLD / UNSOLD overlay ─────────────────────────

/** `spread` scales how far the bits fly: 1 for a full screen, less inside a card. */
function Confetti({ color, spread = 1 }: { color: string; spread?: number }) {
  const bits = useMemo(
    () => Array.from({ length: 24 }, (_, i) => ({ i, x: (Math.random() - 0.5) * 900 * spread, y: (-Math.random() * 500 - 100) * spread, r: Math.random() * 720 - 360, c: i % 3 === 0 ? '#ffb020' : i % 3 === 1 ? color : '#ffffff', s: 6 + Math.random() * 8 })),
    [color, spread],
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

/**
 * The SOLD / UNSOLD event to celebrate right now, for `duration` ms after the hammer falls; null otherwise.
 * The event already current when the page opened is never replayed. `dismiss` ends it early.
 */
export function useHammerEvent(snap: Snapshot | null, duration = 3200) {
  const [show, setShow] = useState<AuctionEvent | null>(null)
  const lastAt = useRef<number | null>(null)
  // Set by the first snapshot seen, even one with no event yet: so the very first sale still celebrates.
  const seen = useRef(false)
  // Timer in a ref: any rebroadcast during the overlay re-runs the effect, and clearing the
  // timer in its cleanup used to leave the overlay stuck until someone clicked it.
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (hide.current) clearTimeout(hide.current)
  }, [])
  useEffect(() => {
    if (!snap) return
    const e = snap.lastEvent
    if (!seen.current) {
      seen.current = true
      lastAt.current = e?.at ?? null // don't replay the event that was already current when the page opened
      return
    }
    if (!e || e.at === lastAt.current) return
    lastAt.current = e.at
    if (hide.current) clearTimeout(hide.current)
    if (e.type === 'SOLD' || e.type === 'UNSOLD') {
      setShow(e)
      hide.current = setTimeout(() => setShow(null), duration)
    } else setShow(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.lastEvent, !!snap, duration])
  return { show, dismiss: () => setShow(null) }
}

export function HammerOverlay({ snap, duration = 3200 }: { snap: Snapshot | null; duration?: number }) {
  const { show, dismiss } = useHammerEvent(snap, duration)
  const record = !!show && !!snap && show.type === 'SOLD' && isRecordSale(snap, show.playerId, show.amount)
  const player = show && snap ? (snap.current && snap.current.player.id === show.playerId ? snap.current.player : snap.sold.find((p) => p.id === show.playerId)) : null
  const team = show?.teamId ? snap?.teams.find((t) => t.id === show.teamId) : null
  const sold = show?.type === 'SOLD'
  const color = team?.color ?? '#ffb020'

  return (
    <AnimatePresence>
      {show && player && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-ink-950/85 p-6 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={dismiss}>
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

/**
 * The hammer moment inside a card (the owner's "On the block"): the card dims, a SOLD or UNSOLD stamp slams
 * down, and the buyer and price come in, with confetti in the team's colour. When `myTeamId` bought, it says
 * so. The card must be `relative overflow-hidden`; a tap clears it.
 */
export function HammerStamp({ snap, myTeamId, duration = 3600 }: { snap: Snapshot | null; myTeamId?: string; duration?: number }) {
  const { show, dismiss } = useHammerEvent(snap, duration)
  const sold = show?.type === 'SOLD'
  const team = show?.teamId ? snap?.teams.find((t) => t.id === show.teamId) : null
  const color = team?.color ?? '#ffb020'
  const mine = sold && !!myTeamId && show?.teamId === myTeamId
  const record = sold && !!snap && isRecordSale(snap, show?.playerId, show?.amount)
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={show.at}
          role="status"
          aria-live="assertive"
          className="absolute inset-0 z-30 grid cursor-pointer place-items-center overflow-hidden bg-ink-950/80 p-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={dismiss}
        >
          <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(520px 260px at 50% 45%, ${sold ? color : '#ff4d6d'}40, transparent 70%)` }} />
          {sold && <Confetti color={color} spread={0.6} />}
          {mine && <Confetti color="#c8ff2e" spread={0.6} />}
          <div className="relative flex flex-col items-center text-center">
            {mine && (
              <motion.p initial={{ y: -16, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: 0.5, type: 'spring', stiffness: 300, damping: 16 }} className="mb-4 rounded-full bg-lime-bright px-4 py-1 font-display text-sm font-black uppercase tracking-[0.25em] text-on-accent shadow-[0_0_30px_rgba(200,255,46,0.55)]">
                Your buy!
              </motion.p>
            )}
            {record && !mine && (
              <motion.p initial={{ scale: 0 }} animate={{ scale: [0, 1.2, 1] }} transition={{ delay: 0.5, duration: 0.45 }} className="mb-4 rounded-full bg-gold-bright px-4 py-1 font-display text-sm font-black uppercase tracking-[0.25em] text-on-gold">
                Record buy
              </motion.p>
            )}
            <div className="relative">
              <motion.div
                initial={{ scale: 3, rotate: -25, opacity: 0 }}
                animate={{ scale: 1, rotate: -8, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 13 }}
                className={cn('rounded-2xl border-[5px] bg-ink-950/70 px-6 py-1.5 font-display text-5xl font-black tracking-widest @2xl:text-6xl', sold ? 'border-gold text-gold' : 'border-rose-hot text-rose-hot')}
              >
                {sold ? 'SOLD' : 'UNSOLD'}
              </motion.div>
              {sold && (
                <motion.div initial={{ rotate: -70, x: -30, opacity: 0 }} animate={{ rotate: [-70, 20, 0], x: 0, opacity: 1 }} transition={{ delay: 0.05, duration: 0.5 }} className="absolute -bottom-5 -left-7 grid h-12 w-12 place-items-center rounded-xl bg-gold-bright text-on-gold shadow-2xl">
                  <Gavel className="h-6 w-6" />
                </motion.div>
              )}
            </div>
            {show.name && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-6 font-display text-2xl font-extrabold">{show.name}</motion.p>}
            {sold && team ? (
              <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }} className="mt-3 flex flex-col items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-4" style={{ background: `${color}2a` }}>
                  <Avatar src={team.logoUrl} name={team.shortName} size={30} rounded="xl" color={color} />
                  <span className="text-lg font-bold" style={{ color: tintText(color) }}>{team.name}</span>
                </span>
                <span className="font-display text-4xl font-black text-gold tabular">{money(show.amount ?? 0, snap!.tournament.currency)}</span>
              </motion.div>
            ) : (
              !sold && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mt-3 max-w-xs text-sm text-ink-300">No team picked this player — they may come back in the re-auction round.</motion.p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function teamById(teams: SnapshotTeam[], id?: string | null) {
  return id ? teams.find((t) => t.id === id) : undefined
}
