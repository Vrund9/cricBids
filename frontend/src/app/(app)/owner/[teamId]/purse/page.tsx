'use client'

import { PurseTracker } from '@/components/purse-tracker'
import { useOwner } from '../frame'

/** Purse spent and left for every team in the league. */
export default function OwnerPursePage() {
  const { view, team, snap } = useOwner()
  return <PurseTracker tour={view.tournament} teamId={team.id} teams={view.teams} players={view.players} snap={snap} />
}
