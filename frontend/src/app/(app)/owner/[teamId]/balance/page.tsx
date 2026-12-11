'use client'

import { useMemo } from 'react'
import { BalanceSheet } from '@/components/balance-sheet'
import { buildLedger } from '@/lib/ledger'
import { useOwner } from '../frame'

/** The team's balance sheet: its purse, every player it paid for and the balance after each. */
export default function OwnerBalancePage() {
  const { view, team } = useOwner()
  const t = view.tournament
  // The team record and player list are refetched together after each sale, so the sheet always adds up.
  const ledger = useMemo(() => buildLedger(team.id, team.purse, view.players, t.teamPurse), [team.id, team.purse, view.players, t.teamPurse])
  return <BalanceSheet team={team} ledger={ledger} currency={t.currency} maxSquad={t.maxSquad} title="Your balance sheet · only your team and the organiser see it" />
}
