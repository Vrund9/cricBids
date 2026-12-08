'use client'

import { ROLE_LABEL, normRole } from '@/components/squad'
import { ShortlistStar } from '@/components/team-squad'
import { Avatar, Badge } from '@/components/ui'
import { moneyShort, roleMeta } from '@/lib/format'
import type { OwnerPlayer, OwnerTeam } from '@/lib/types'
import { cn } from '@/lib/cn'

/** One player in the owner's lists: who they are, where they went (or their base price), and the shortlist star. */
export function PlayerRow({ p, base, currency, soldTo, mine, on, onToggle }: { p: OwnerPlayer; base: number; currency: string; soldTo?: OwnerTeam; mine: boolean; on: boolean; onToggle: () => void }) {
  const rm = roleMeta(p.role)
  const facts = [p.category && `Cat ${p.category}`, p.battingStyle, p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' ? p.bowlingStyle : null, p.age ? `${p.age} yrs` : null, p.city].filter(Boolean).join(' · ')
  return (
    <li className={cn('flex items-center gap-3 px-4 py-3', p.status === 'LIVE' && 'bg-rose-hot/5')}>
      <span className="hidden w-8 shrink-0 text-right font-mono text-xs text-ink-400 sm:inline">#{p.serial}</span>
      <Avatar src={p.photoUrl} name={p.name} size={40} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span className="truncate">{p.name}</span>
          <Badge color={rm.color}>{p.roleLabel || rm.short}</Badge>
          {p.status === 'LIVE' && <Badge color="#ff4d6d">on the block</Badge>}
        </p>
        <p className="truncate text-xs text-ink-400">{facts || ROLE_LABEL[normRole(p.role)]}</p>
      </div>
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
    </li>
  )
}
