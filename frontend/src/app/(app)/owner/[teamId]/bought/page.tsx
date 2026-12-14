'use client'

import { useEffect, useState } from 'react'
import { LayoutGrid, List } from 'lucide-react'
import { BoughtPlayers, LeagueBuys, SquadBoard, useSquad } from '@/components/team-squad'
import { Avatar } from '@/components/ui'
import { cn } from '@/lib/cn'
import { moneyShort } from '@/lib/format'
import { useOwner } from '../frame'

const VIEW_KEY = 'cricbid.buysView'
type BuysView = 'list' | 'cards'

/**
 * Every player this team has bought, then every other team's buys — any owner can read their rivals' squads.
 * The two halves look different on purpose: the owner's squad sits in a lime frame with "Yours" tags,
 * rival squads carry their team colour down the side and on every card. By default, a squad board instead: every
 * team side by side in compact lists. The choice is remembered on this device.
 */
export default function OwnerBoughtPage() {
  const { view, team, snap } = useOwner()
  const t = view.tournament
  const { squad, spent, purse } = useSquad(t, team, view.players, snap)
  const [shown, setShown] = useState<BuysView>('list')
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === 'cards') setShown('cards')
    } catch {}
  }, [])
  const pickView = (v: BuysView) => {
    setShown(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {}
  }
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar src={team.logoUrl} name={team.shortName} size={36} rounded="xl" color={team.color} />
          <h2 className="font-display text-xl font-bold">Your squad</h2>
          <span className="rounded-full bg-lime-glow/15 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-lime-glow">You</span>
          <span className="text-sm font-semibold text-ink-300">{team.name} · spent {moneyShort(spent, t.currency)} · {moneyShort(purse, t.currency)} left</span>
          <div role="radiogroup" aria-label="Show players as" className="ml-auto inline-flex rounded-xl border border-white/10 p-1">
            {([['list', 'List', List], ['cards', 'Cards', LayoutGrid]] as const).map(([v, label, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={shown === v} onClick={() => pickView(v)} className={cn('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition', shown === v ? 'bg-white/10 text-white' : 'text-ink-300 hover:text-white')}>
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
        </div>
        {shown === 'list' ? (
          <SquadBoard teams={view.teams.map((x) => (x.id === team.id ? { ...x, purse } : x))} players={view.players} myId={team.id} currency={t.currency} />
        ) : (
          <BoughtPlayers squad={squad} color={team.color} currency={t.currency} title="Bought by you" mine />
        )}
      </section>
      {shown === 'cards' && (
        <div className="border-t border-white/10 pt-8">
          <LeagueBuys teams={view.teams} players={view.players} excludeId={team.id} currency={t.currency} />
        </div>
      )}
    </div>
  )
}
