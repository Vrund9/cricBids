'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { toast } from 'sonner'
import { BalanceSheet } from '@/components/balance-sheet'
import { useTournament } from '@/components/tournament-context'
import { Avatar, Button, Card, PageLoader } from '@/components/ui'
import { api } from '@/lib/api'
import { exportBalanceSheets } from '@/lib/excel'
import { moneyShort } from '@/lib/format'
import { buildLedger } from '@/lib/ledger'
import { useLiveAuction } from '@/lib/live'
import type { Player, Team } from '@/lib/types'
import { cn } from '@/lib/cn'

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
  const [pick, setPick] = useState<string>('')
  // Refetch when a sale (or an undo) changes the books — not on every bid.
  const { state: snap } = useLiveAuction({ ownerTournamentId: t.id })
  const changeKey = snap ? `${snap.counts.sold}|${snap.totalSpent}` : ''
  useEffect(() => {
    api<Results>(`/tournaments/${t.id}/auction/results`).then(setR).catch((e) => toast.error(e.message))
  }, [t.id, changeKey])

  const ledgers = useMemo(() => (r ? r.teams.map((team) => ({ team, ledger: buildLedger(team.id, team.purse, r.players, t.teamPurse) })) : []), [r, t.teamPurse])
  if (!r) return <PageLoader />
  const cur = t.currency
  const shown = pick ? ledgers.filter((x) => x.team.id === pick) : ledgers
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

      {/* All teams at a glance: tap one to open its sheet. */}
      <Card className="overflow-hidden">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-ink-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Team</th>
                <th className="px-3 py-3 text-right font-semibold">Total purse</th>
                <th className="px-3 py-3 text-right font-semibold">Spent</th>
                <th className="px-3 py-3 text-right font-semibold">Remaining</th>
                <th className="px-3 py-3 text-right font-semibold">Players</th>
                <th className="w-40 px-5 py-3 font-semibold">Used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {ledgers.map(({ team, ledger }) => {
                const used = ledger.opening ? Math.min(100, (ledger.spent / ledger.opening) * 100) : 0
                return (
                  <tr key={team.id} onClick={() => setPick(pick === team.id ? '' : team.id)} className={cn('cursor-pointer transition hover:bg-white/[0.03]', pick === team.id && 'bg-white/[0.05]')}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2.5">
                        <Avatar src={team.logoUrl} name={team.shortName} size={28} rounded="xl" color={team.color} />
                        <span className="truncate font-semibold">{team.name}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular">{moneyShort(ledger.opening, cur)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-gold tabular">{moneyShort(ledger.spent, cur)}</td>
                    <td className="px-3 py-3 text-right font-bold text-lime-glow tabular">{moneyShort(ledger.remaining, cur)}</td>
                    <td className="px-3 py-3 text-right tabular">{ledger.entries.length}/{t.maxSquad}</td>
                    <td className="px-5 py-3">
                      <div className="h-1.5 overflow-hidden rounded-full bg-lime-glow/15"><div className="h-full rounded-full bg-gold" style={{ width: `${used}%` }} /></div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Team">
        {[{ id: '', name: 'All teams' }, ...r.teams].map((x) => (
          <button key={x.id} role="radio" aria-checked={pick === x.id} onClick={() => setPick(x.id)} className={cn('shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition', pick === x.id ? 'border-white/25 bg-white/10 text-white' : 'border-white/10 text-ink-300 hover:text-white')}>
            {x.name}
          </button>
        ))}
      </div>

      <div className={cn('grid gap-6', !pick && 'xl:grid-cols-2')}>
        {shown.map(({ team, ledger }) => (
          <BalanceSheet key={team.id} team={team} ledger={ledger} currency={cur} maxSquad={t.maxSquad} />
        ))}
      </div>
    </div>
  )
}
