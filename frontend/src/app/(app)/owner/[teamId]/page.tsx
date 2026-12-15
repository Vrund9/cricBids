'use client'

import { ConnIndicator } from '@/components/auction'
import { OnTheBlock, StillAvailable, hasBlockPlayer, useSquad } from '@/components/team-squad'
import { cn } from '@/lib/cn'
import { useOwner } from './frame'

/**
 * My team: the player on the block beside the players still available, so the owner can weigh the live
 * player against who's left. Squad balance has its own tab.
 */
export default function OwnerTeamPage() {
  const { view, team, shortlist, toggle, ranges, snap, conn, viewers, skew } = useOwner()
  const t = view.tournament
  const s = useSquad(t, team, view.players, snap)
  const list = { shortlist, onToggle: toggle, ranges }
  const running = t.status === 'LIVE' || t.status === 'PAUSED'
  const onBlock = hasBlockPlayer(snap)
  return (
    <div className="space-y-6">
      {running && <div className="flex justify-end"><ConnIndicator conn={conn} viewers={viewers} /></div>}
      <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-6', onBlock && 'xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]')}>
        {onBlock && <OnTheBlock snap={snap} skew={skew} tour={t} needs={s.needs} slots={s.slots} maxBid={s.maxBid} shortlist={list} teamId={team.id} className="xl:sticky xl:top-4" />}
        <StillAvailable pool={s.pool} needs={s.needs} tour={t} maxBid={s.slots ? s.maxBid : null} shortlist={list} />
      </div>
    </div>
  )
}
