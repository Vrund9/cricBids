'use client'

import { BoughtPlayers, LeagueBuys, useSquad } from '@/components/team-squad'
import { Avatar } from '@/components/ui'
import { moneyShort } from '@/lib/format'
import { useOwner } from '../frame'

/**
 * Every player this team has bought, then every other team's buys — any owner can read their rivals' squads.
 * The two halves look different on purpose: the owner's squad sits in a lime frame with "Yours" tags,
 * rival squads carry their team colour down the side and on every card.
 */
export default function OwnerBoughtPage() {
  const { view, team, snap } = useOwner()
  const t = view.tournament
  const { squad, spent, purse } = useSquad(t, team, view.players, snap)
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar src={team.logoUrl} name={team.shortName} size={36} rounded="xl" color={team.color} />
          <h2 className="font-display text-xl font-bold">Your squad</h2>
          <span className="rounded-full bg-lime-glow/15 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-lime-glow">You</span>
          <span className="text-sm font-semibold text-ink-300">{team.name} · spent {moneyShort(spent, t.currency)} · {moneyShort(purse, t.currency)} left</span>
        </div>
        <BoughtPlayers squad={squad} color={team.color} currency={t.currency} title="Bought by you" mine />
      </section>
      <div className="border-t border-white/10 pt-8">
        <LeagueBuys teams={view.teams} players={view.players} excludeId={team.id} currency={t.currency} />
      </div>
    </div>
  )
}
