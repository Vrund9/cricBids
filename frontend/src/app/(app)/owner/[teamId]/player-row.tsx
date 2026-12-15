'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ExternalLink, Target } from 'lucide-react'
import { ROLE_LABEL, normRole } from '@/components/squad'
import { ScoreBar, ShortlistStar } from '@/components/team-squad'
import { Avatar, Badge, Button, Input, PlayerName } from '@/components/ui'
import { asLink, asScore, briefValue, linkLabel } from '@/lib/display'
import { moneyShort, roleMeta } from '@/lib/format'
import { OWNER_BUILTINS, columnValue, type OwnerColumn } from '@/lib/owner-columns'
import type { OwnerPlayer, OwnerTeam, ShortlistRange } from '@/lib/types'
import { cn } from '@/lib/cn'

/** "₹5K – ₹10K", "up to ₹10K" or "from ₹5K"; null when no range is set. */
export function rangeText(range: ShortlistRange | undefined, currency: string) {
  if (!range || (range.min == null && range.max == null)) return null
  if (range.min != null && range.max != null) return `${moneyShort(range.min, currency)} – ${moneyShort(range.max, currency)}`
  return range.max != null ? `up to ${moneyShort(range.max, currency)}` : `from ${moneyShort(range.min, currency)}`
}

/**
 * One player in the owner's lists: who they are, where they went (or their base price), and the shortlist star.
 * Tap the player to see everything the organiser has on them and, once shortlisted, the price range to buy in.
 */
export function PlayerRow({ p, base, currency, soldTo, mine, on, onToggle, range, onRange, columns }: {
  p: OwnerPlayer
  /** The details the owner chose to see on each row (Columns menu) */
  columns: OwnerColumn[]
  base: number
  currency: string
  soldTo?: OwnerTeam
  mine: boolean
  on: boolean
  onToggle: () => void
  range?: ShortlistRange
  onRange: (range: ShortlistRange) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const rm = roleMeta(p.role)
  // Standard fields read on their own ("Cat A", "Right-hand bat"); sheet details keep their label ("WK skills 4/5").
  const facts = columns.map((c) => ({ c, v: columnValue(p, c.key), plain: OWNER_BUILTINS.some((b) => b.key === c.key) })).filter((x) => x.v)
  // A row stays one tidy line: the first few details, then "+N more" (tap the player to see everything).
  const SHOWN = 4
  const target = on ? rangeText(range, currency) : null
  return (
    <li className={cn(p.status === 'LIVE' && 'bg-rose-hot/5')}>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="hidden w-8 shrink-0 text-right font-mono text-sm text-ink-300 sm:inline">#{p.serial}</span>
        {/* A div, not a <button>: the name inside can be a link to the player's profile. */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              setOpen((o) => !o)
            }
          }}
          aria-expanded={open}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-lime-glow/50"
        >
          <Avatar src={p.photoUrl} name={p.name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
              <PlayerName name={p.name} url={p.profileUrl} className="truncate" />
              <Badge color={rm.color}>{p.roleLabel || rm.short}</Badge>
              {p.status === 'LIVE' && <Badge color="#ff4d6d">on the block</Badge>}
            </span>
            {facts.length ? (
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {facts.slice(0, SHOWN).map(({ c, v, plain }) => {
                  const link = asLink(v)
                  // A rating ("4/5") gets a small bar, like the auction player card.
                  const score = !link && asScore(v)
                  if (score) {
                    return (
                      <span key={c.key} className="inline-flex items-center gap-1.5 rounded-md border border-white/5 bg-white/[0.04] px-2 py-0.5 text-[13px]" title={`${c.label}: ${v}`}>
                        <span className="shrink-0 text-ink-300">{c.label}</span>
                        <span className="font-semibold text-ink-100 tabular">{score.n}<span className="text-ink-300">/{score.max}</span></span>
                        <ScoreBar n={score.n} max={score.max} className="w-10" />
                      </span>
                    )
                  }
                  return (
                    <span key={c.key} className="inline-flex max-w-[16rem] items-baseline gap-1 truncate rounded-md border border-white/5 bg-white/[0.04] px-2 py-0.5 text-[13px]" title={`${c.label}: ${v}`}>
                      {!plain && <span className="shrink-0 text-ink-300">{c.label}</span>}
                      <span className="truncate font-semibold text-ink-100">{link ? linkLabel(link) : briefValue(v)}</span>
                    </span>
                  )
                })}
                {facts.length > SHOWN && <span className="rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-lime-glow">+{facts.length - SHOWN} more</span>}
              </span>
            ) : (
              <span className="block truncate text-[13px] text-ink-300">{ROLE_LABEL[normRole(p.role)]}</span>
            )}
            {target && (
              <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-gold">
                <Target className="h-3 w-3" /> Target {target}
              </span>
            )}
          </span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-400 transition-transform', open && 'rotate-180')} />
        </div>
        <div className="w-20 shrink-0 text-right sm:w-36">
          {p.status === 'SOLD' ? (
            <>
              <p className={cn('truncate text-sm font-semibold', mine ? 'text-lime-glow' : 'text-ink-200')}>{mine ? 'Your team' : soldTo?.shortName ?? 'Sold'}</p>
              <p className="font-mono text-sm text-gold">{p.soldPrice ? moneyShort(p.soldPrice, currency) : 'Retained'}</p>
            </>
          ) : (
            <>
              <p className="text-xs text-ink-300">{p.status === 'UNSOLD' ? 'Unsold · base' : 'Base price'}</p>
              <p className="font-mono text-sm font-semibold">{moneyShort(base, currency)}</p>
            </>
          )}
        </div>
        <ShortlistStar on={on} onClick={onToggle} name={p.name} />
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="mx-4 mb-4 space-y-4 rounded-2xl border border-white/5 bg-ink-950/40 p-4 sm:ml-[4.75rem]">
              <PlayerFacts p={p} />
              {p.status !== 'SOLD' && (on ? <RangeEditor range={range} base={base} currency={currency} onSave={onRange} /> : (
                <p className="text-xs text-ink-400">Star this player to plan the price range you want to buy them in.</p>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

/**
 * Everything the organiser has on the player, as a grid of small tiles (label on top, answer below):
 * ratings first with a bar, then the answers; links open in a new tab.
 */
function PlayerFacts({ p }: { p: OwnerPlayer }) {
  const details = p.details ?? []
  if (!details.length) return <p className="text-xs text-ink-400">No more details for this player.</p>
  const scores = details.filter((d) => asScore(d.value, d.max))
  const words = details.filter((d) => !asScore(d.value, d.max))
  const tile = 'min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5'
  const label = 'truncate text-xs font-bold uppercase tracking-wider text-lime-glow'
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {scores.map((d) => {
        const s = asScore(d.value, d.max)!
        return (
          <li key={d.key} className={tile}>
            <p className={label} title={d.label}>{d.label}</p>
            <p className="font-display text-lg font-black tabular">{s.n}<span className="ml-0.5 text-sm font-bold text-ink-200">/{s.max}</span></p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-lime-bright" style={{ width: `${(s.n / s.max) * 100}%` }} />
            </div>
          </li>
        )
      })}
      {words.map((d) => {
        const link = asLink(d.value)
        const brief = briefValue(d.value)
        return (
          <li key={d.key} className={cn(tile, !link && brief.length > 40 && 'col-span-2')}>
            <p className={label} title={d.label}>{d.label}</p>
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-lime-glow/10 px-2 py-1 text-xs font-semibold text-lime-glow hover:bg-lime-glow/15" title={link}>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Open {linkLabel(link)}</span>
              </a>
            ) : (
              // The full answer (with any note in brackets) shows on hover.
              <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-ink-100" title={d.value}>{brief}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The price range the team plans to buy the player in — part of the team's private strategy. */
function RangeEditor({ range, base, currency, onSave }: { range?: ShortlistRange; base: number; currency: string; onSave: (r: ShortlistRange) => Promise<boolean> }) {
  const [min, setMin] = useState(range?.min != null ? String(range.min) : '')
  const [max, setMax] = useState(range?.max != null ? String(range.max) : '')
  const [saving, setSaving] = useState(false)
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))))
  const lo = num(min)
  const hi = num(max)
  const invalid = (lo !== null && Number.isNaN(lo)) || (hi !== null && Number.isNaN(hi)) || (lo !== null && hi !== null && lo > hi)
  const save = async (r: ShortlistRange) => {
    setSaving(true)
    const ok = await onSave(r)
    setSaving(false)
    return ok
  }
  return (
    <form
      className="rounded-xl border border-gold/25 bg-gold/5 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!invalid) void save({ min: lo, max: hi })
      }}
    >
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.15em] text-gold"><Target className="h-3.5 w-3.5" /> Your price range</p>
      <p className="mt-0.5 text-xs text-ink-400">What your team is ready to pay. Base price {moneyShort(base, currency)}. Only your team sees this.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input type="number" min={0} inputMode="numeric" className="h-9 w-32" placeholder="From" value={min} onChange={(e) => setMin(e.target.value)} aria-label="Lowest price" />
        <span className="text-ink-400">–</span>
        <Input type="number" min={0} inputMode="numeric" className="h-9 w-32" placeholder="Up to" value={max} onChange={(e) => setMax(e.target.value)} aria-label="Highest price" />
        <Button type="submit" size="sm" loading={saving} disabled={invalid}>Save range</Button>
        {(range?.min != null || range?.max != null) && (
          <Button type="button" size="sm" variant="ghost" onClick={async () => { if (await save({ min: null, max: null })) { setMin(''); setMax('') } }}>Clear</Button>
        )}
      </div>
      {lo !== null && hi !== null && lo > hi && <p className="mt-2 text-xs text-rose-hot">The lowest price can’t be more than the highest.</p>}
      {(lo !== null || hi !== null) && !invalid && <p className="mt-2 text-xs text-ink-300">{rangeText({ min: lo, max: hi }, currency)}</p>}
    </form>
  )
}
