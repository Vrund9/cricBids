'use client'

import { useMemo } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { BalanceBoard } from '@/components/balance-sheet'
import { Button } from '@/components/ui'
import { exportBalanceSheets } from '@/lib/excel'
import { moneyShort } from '@/lib/format'
import { buildLedger } from '@/lib/ledger'
import { useOwner } from '../frame'

/**
 * Every team's balance sheet, as the organiser sees it: each purse, what every player cost and what's left.
 * Every team's sheet two across, the owner's own team first; tap a team to open just its sheet.
 */
export default function OwnerBalancePage() {
  const { view, team } = useOwner()
  const t = view.tournament
  // Teams and players are refetched together after each sale, so every sheet always adds up. The owner's own
  // team record is the freshest copy of their purse.
  const teams = useMemo(() => view.teams.map((x) => (x.id === team.id ? { ...x, purse: team.purse } : x)), [view.teams, team.id, team.purse])
  const ledgers = useMemo(() => teams.map((x) => ({ team: x, ledger: buildLedger(x.id, x.purse, view.players, t.teamPurse) })), [teams, view.players, t.teamPurse])
  const cur = t.currency
  const totalSpent = ledgers.reduce((a, x) => a + x.ledger.spent, 0)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Balance sheet</h2>
          <p className="text-sm text-ink-400">Every team’s purse of {moneyShort(t.teamPurse, cur)}, what each player cost and what’s left. {totalSpent ? `${moneyShort(totalSpent, cur)} spent so far.` : ''}</p>
        </div>
        <Button variant="secondary" onClick={() => exportBalanceSheets(view.players, teams, t)}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
      </div>
      <BalanceBoard ledgers={ledgers} currency={cur} maxSquad={t.maxSquad} myId={team.id} />
    </div>
  )
}
