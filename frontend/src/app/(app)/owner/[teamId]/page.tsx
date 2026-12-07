'use client'

import { TeamSquad } from '@/components/team-squad'
import { useOwner } from './frame'

/** My team: the squad, its role balance and the players still available — the same analysis the organiser sees. */
export default function OwnerTeamPage() {
  const { view, team, shortlist, toggle, snap, conn, viewers } = useOwner()
  return <TeamSquad tournament={view.tournament} team={team} players={view.players} snap={snap} conn={conn} viewers={viewers} shortlist={{ shortlist, onToggle: toggle }} />
}
