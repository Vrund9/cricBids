'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { useTournament } from '@/components/tournament-context'
import { TeamSquad } from '@/components/team-squad'
import { EmptyState, PageLoader } from '@/components/ui'
import { api } from '@/lib/api'
import { useLiveAuction } from '@/lib/live'
import type { Player, Team, Tournament } from '@/lib/types'

interface Results {
  tournament: Tournament
  teams: Team[]
  players: Player[]
}

/** The organiser's view of one team's war room. Opens in its own tab from the control room and stays live. */
export default function TeamSquadPage() {
  const { t } = useTournament()
  const { teamId } = useParams<{ teamId: string }>()
  const { state: snap, conn, viewers, skew } = useLiveAuction({ ownerTournamentId: t.id })
  const [r, setR] = useState<Results | null>(null)

  const load = useCallback(() => api<Results>(`/tournaments/${t.id}/auction/results`).then(setR).catch((e) => toast.error((e as Error).message)), [t.id])
  // Refetch only when a sale, unsold call or new player changes the picture — not on every bid.
  const changeKey = snap ? `${snap.counts.sold}|${snap.counts.unsold}|${snap.counts.available}|${snap.tournament.status}|${snap.current?.player.id ?? ''}|${snap.current?.player.status ?? ''}` : ''
  useEffect(() => {
    void load()
  }, [load, changeKey])

  const team = r?.teams.find((x) => x.id === teamId)
  if (!r) return <PageLoader />
  if (!team) {
    return (
      <EmptyState title="Team not found" action={<Link href={`/t/${t.id}/teams`} className="text-sm font-semibold text-lime-glow">Back to teams</Link>}>
        This team may have been removed.
      </EmptyState>
    )
  }

  return (
    <TeamSquad
      tournament={r.tournament}
      team={team}
      players={r.players}
      snap={snap}
      conn={conn}
      viewers={viewers}
      skew={skew}
      header={
        <Link href={`/t/${t.id}/teams`} className="inline-flex items-center gap-1 text-xs text-ink-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> All teams
        </Link>
      }
    />
  )
}
