'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { toast } from 'sonner'
import { BalanceBoard } from '@/components/balance-sheet'
import { useTournament } from '@/components/tournament-context'
import { Button, PageLoader } from '@/components/ui'
import { api } from '@/lib/api'
import { exportBalanceSheets } from '@/lib/excel'
import { moneyShort } from '@/lib/format'
import { buildLedger } from '@/lib/ledger'
import { useLiveAuction } from '@/lib/live'
import type { Player, Team } from '@/lib/types'

interface Results {
  teams: Team[]
  players: Player[]
}

/**
 * Every team's balance sheet: the purse each started with, what each player cost and what's left —
 * an overview of all teams, then one team's full sheet (or all of them). Updates live during the auction.
 */
export default function BalancePage() {
  const { t } = useTournament()
  const [r, setR] = useState<Results | null>(null)
  // Refetch when a sale (or an undo) changes the books — not on every bid.
  const { state: snap } = useLiveAuction({ ownerTournamentId: t.id })
  const changeKey = snap ? `${snap.counts.sold}|${snap.totalSpent}` : ''
  useEffect(() => {
    api<Results>(`/tournaments/${t.id}/auction/results`).then(setR).catch((e) => toast.error(e.message))
  }, [t.id, changeKey])

  const ledgers = useMemo(() => (r ? r.teams.map((team) => ({ team, ledger: buildLedger(team.id, team.purse, r.players, t.teamPurse) })) : []), [r, t.teamPurse])
  if (!r) return <PageLoader />
  const cur = t.currency
  const totalSpent = ledgers.reduce((a, x) => a + x.ledger.spent, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Balance sheet</h2>
          <p className="text-sm text-ink-400">Each team’s purse of {moneyShort(t.teamPurse, cur)}, what every player cost and what’s left. {totalSpent ? `${moneyShort(totalSpent, cur)} spent so far.` : ''}</p>
        </div>
        <Button variant="secondary" onClick={() => exportBalanceSheets(r.players, r.teams, t)}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
      </div>

      <BalanceBoard ledgers={ledgers} currency={cur} maxSquad={t.maxSquad} />
    </div>
  )
}
