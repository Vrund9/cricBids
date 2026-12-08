'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Target } from 'lucide-react'
import { ROLE_LABEL, normRole } from '@/components/squad'
import { ShortlistStar } from '@/components/team-squad'
import { Avatar, Badge, Button, Input } from '@/components/ui'
import { asLink, asScore, briefValue } from '@/lib/display'
import { moneyShort, roleMeta } from '@/lib/format'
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
export function PlayerRow({ p, base, currency, soldTo, mine, on, onToggle, range, onRange }: {
  p: OwnerPlayer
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
  const facts = [p.category && `Cat ${p.category}`, p.battingStyle, p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' ? p.bowlingStyle : null, p.age ? `${p.age} yrs` : null, p.city].filter(Boolean).join(' · ')
  const target = on ? rangeText(range, currency) : null
  return (
    <li className={cn(p.status === 'LIVE' && 'bg-rose-hot/5')}>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="hidden w-8 shrink-0 text-right font-mono text-xs text-ink-400 sm:inline">#{p.serial}</span>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar src={p.photoUrl} name={p.name} size={40} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span className="truncate">{p.name}</span>
              <Badge color={rm.color}>{p.roleLabel || rm.short}</Badge>
              {p.status === 'LIVE' && <Badge color="#ff4d6d">on the block</Badge>}
            </span>
            <span className="block truncate text-xs text-ink-400">{facts || ROLE_LABEL[normRole(p.role)]}</span>
            {target && (
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-gold">
                <Target className="h-3 w-3" /> Target {target}
              </span>
            )}
          </span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-400 transition-transform', open && 'rotate-180')} />
        </button>
        <div className="w-20 shrink-0 text-right sm:w-36">
          {p.status === 'SOLD' ? (
            <>
              <p className={cn('truncate text-xs font-semibold', mine ? 'text-lime-glow' : 'text-ink-200')}>{mine ? 'Your team' : soldTo?.shortName ?? 'Sold'}</p>
              <p className="font-mono text-xs text-gold">{p.soldPrice ? moneyShort(p.soldPrice, currency) : 'Retained'}</p>
            </>
          ) : (
            <>
              <p className="text-[11px] text-ink-400">{p.status === 'UNSOLD' ? 'Unsold · base' : 'Base price'}</p>
              <p className="font-mono text-xs font-semibold">{moneyShort(base, currency)}</p>
            </>
          )}
        </div>
        <ShortlistStar on={on} onClick={onToggle} name={p.name} />
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="space-y-4 px-4 pb-4 sm:pl-[4.75rem]">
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

/** Everything the organiser has on the player: ratings as bars, answers as label and value. */
function PlayerFacts({ p }: { p: OwnerPlayer }) {
  const details = p.details ?? []
  if (!details.length) return <p className="text-xs text-ink-400">No more details for this player.</p>
  const scores = details.filter((d) => asScore(d.value, d.max))
  const words = details.filter((d) => !asScore(d.value, d.max))
  return (
    <div className="space-y-3">
      {scores.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {scores.map((d) => {
            const s = asScore(d.value, d.max)!
            return (
              <li key={d.key} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <p className="truncate text-[11px] font-bold uppercase tracking-wider text-lime-glow" title={d.label}>{d.label}</p>
                <p className="font-display text-lg font-black tabular">{s.n}<span className="ml-0.5 text-sm font-bold text-ink-200">/{s.max}</span></p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-lime-bright" style={{ width: `${(s.n / s.max) * 100}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {words.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {words.map((d) => {
            const link = asLink(d.value)
            return (
              <div key={d.key} className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2">
                <dt className="min-w-0 shrink truncate text-xs text-ink-400" title={d.label}>{d.label}</dt>
                <dd className="min-w-0 max-w-[65%] text-right text-sm font-semibold text-ink-100" title={d.value}>
                  {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="truncate text-lime-glow hover:underline">{link.replace(/^https?:\/\/(www\.)?/, '')}</a> : briefValue(d.value)}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
    </div>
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
