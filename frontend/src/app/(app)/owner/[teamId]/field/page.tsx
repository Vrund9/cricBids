'use client'

import { FieldCard, useSquad } from '@/components/team-squad'
import { useOwner } from '../frame'

/** The team's squad laid out on a cricket field. */
export default function OwnerFieldPage() {
  const { view, team, snap } = useOwner()
  const t = view.tournament
  const { squad, squadDone } = useSquad(t, team, view.players, snap)
  return <FieldCard team={team} squad={squad} maxSquad={t.maxSquad} squadDone={squadDone} currency={t.currency} />
}
