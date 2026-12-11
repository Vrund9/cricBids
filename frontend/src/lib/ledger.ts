/**
 * A team's balance sheet: the purse it started with, every player it paid for (retained before the
 * auction, then bought in the order they were sold) and the balance after each one.
 */

export interface LedgerPlayer {
  id: string
  serial: number
  name: string
  role: string
  roleLabel?: string | null
  photoUrl?: string | null
  status: string
  soldTeamId?: string | null
  soldPrice?: number | null
  soldAt?: string | null
  retained?: boolean
}

export interface LedgerEntry {
  player: LedgerPlayer
  kind: 'Retained' | 'Bought'
  amount: number
  /** Purse left after this player */
  balance: number
}

export interface Ledger {
  opening: number
  entries: LedgerEntry[]
  spent: number
  /** What the purse should be from the entries alone */
  closing: number
  /** The team's actual purse; differs from `closing` only if it was changed some other way */
  remaining: number
  adjustment: number
}

const time = (p: LedgerPlayer) => (p.soldAt ? new Date(p.soldAt).getTime() : 0)

export function buildLedger(teamId: string, purse: number, players: LedgerPlayer[], opening: number): Ledger {
  const own = players
    .filter((p) => p.status === 'SOLD' && p.soldTeamId === teamId)
    .sort((a, b) => Number(!!b.retained) - Number(!!a.retained) || time(a) - time(b) || a.serial - b.serial)
  let balance = opening
  const entries = own.map((player) => {
    const amount = player.soldPrice ?? 0
    balance -= amount
    return { player, kind: player.retained ? ('Retained' as const) : ('Bought' as const), amount, balance }
  })
  const spent = opening - balance
  return { opening, entries, spent, closing: balance, remaining: purse, adjustment: purse - balance }
}
