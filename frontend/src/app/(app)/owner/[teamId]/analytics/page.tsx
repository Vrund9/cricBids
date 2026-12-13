'use client'

import { SquadAnalytics } from '@/components/team-squad'
import { useOwner } from '../frame'

/** Squad balance and the numbers behind it: spend by role, top buys and the league standing. */
export default function OwnerAnalyticsPage() {
  const { view, team, snap } = useOwner()
  return <SquadAnalytics tour={view.tournament} team={team} players={view.players} snap={snap} teams={view.teams} />
}
