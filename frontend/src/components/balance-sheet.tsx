'use client'

import { Wallet } from 'lucide-react'
import { Avatar, Badge, Card } from './ui'
import { money, moneyShort, roleMeta } from '@/lib/format'
import type { Ledger } from '@/lib/ledger'
import { cn } from '@/lib/cn'

export interface BalanceTeam {
  name: string
  shortName: string
  color: string
  logoUrl?: string | null
}

/** Starting purse, spent and remaining, with a bar of how much of the purse is used. */
export function PurseSummary({ ledger, currency, squad, className }: { ledger: Ledger; currency: string; squad?: string; className?: string }) {
  const used = ledger.opening ? Math.min(100, (ledger.spent / ledger.opening) * 100) : 0
  return (
    <div className={className}>
      <dl className={cn('grid gap-3', squad ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
        <Figure label="Total purse" value={moneyShort(ledger.opening, currency)} />
        <Figure label="Spent" value={moneyShort(ledger.spent, currency)} tone="text-gold" />
        <Figure label="Remaining" value={moneyShort(ledger.remaining, currency)} tone="text-lime-glow" />
        {squad && <Figure label="Players" value={squad} />}
      </dl>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-lime-glow/15" title={`${Math.round(used)}% of the purse used`}>
        <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${used}%` }} />
      </div>
      <p className="mt-1.5 flex justify-between text-[11px] text-ink-400">
        <span>{Math.round(used)}% used</span>
        <span>{Math.round(100 - used)}% left</span>
      </p>
    </div>
  )
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className={cn('mt-0.5 font-display text-xl font-black tabular sm:text-2xl', tone)}>{value}</dd>
    </div>
  )
}

/**
 * A team's balance sheet: the starting purse, each player paid for (amount out, balance after) and the
 * purse remaining. Works on phones: each line keeps the player on the left and the money on the right.
 */
export function BalanceSheet({ team, ledger, currency, maxSquad, title }: { team: BalanceTeam; ledger: Ledger; currency: string; maxSquad?: number; title?: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/5 px-5 py-4" style={{ background: `linear-gradient(90deg, ${team.color}30, transparent)` }}>
        <Avatar src={team.logoUrl} name={team.shortName} size={40} rounded="xl" color={team.color} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-lg font-bold">{team.name}</h3>
          <p className="text-xs text-ink-400">{title ?? 'Balance sheet'}</p>
        </div>
      </div>
      <div className="p-5">
        <PurseSummary ledger={ledger} currency={currency} squad={maxSquad ? `${ledger.entries.length}/${maxSquad}` : undefined} />
      </div>
      <div className="border-t border-white/5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2 border-b border-white/5 px-4 py-2 text-[11px] sm:gap-x-4 sm:px-5 font-semibold uppercase tracking-wider text-ink-400">
          <span>Item</span>
          <span className="w-[4.75rem] text-right sm:w-28">Amount</span>
          <span className="w-[4.75rem] text-right sm:w-28">Balance</span>
        </div>
        <ol>
          <Line label={<span className="text-sm font-semibold sm:text-base">Starting purse</span>} amount={<span className="text-ink-300">{money(ledger.opening, currency)}</span>} balance={money(ledger.opening, currency)} />
          {ledger.entries.map((e, i) => {
            const rm = roleMeta(e.player.role)
            return (
              <Line
                key={e.player.id}
                label={
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="w-4 shrink-0 text-right font-mono text-[11px] text-ink-400 sm:w-5">{i + 1}</span>
                    {/* Phones keep the room for the name: no photo or role badge. */}
                    <span className="hidden shrink-0 sm:block"><Avatar src={e.player.photoUrl} name={e.player.name} size={28} /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{e.player.name}</span>
                      <span className="flex items-center gap-1.5 text-[11px] text-ink-400">
                        <span className="hidden sm:inline-flex"><Badge color={rm.color}>{e.player.roleLabel || rm.short}</Badge></span>
                        <span className={e.kind === 'Retained' ? 'text-sky-300' : undefined}>{e.kind}</span>
                      </span>
                    </span>
                  </span>
                }
                amount={<span className="font-semibold text-gold">−{money(e.amount, currency)}</span>}
                balance={money(e.balance, currency)}
              />
            )
          })}
          {ledger.adjustment !== 0 && (
            <Line
              label={<span className="text-ink-300">Other purse changes</span>}
              amount={<span className="font-semibold">{ledger.adjustment > 0 ? '+' : '−'}{money(Math.abs(ledger.adjustment), currency)}</span>}
              balance={money(ledger.remaining, currency)}
            />
          )}
        </ol>
        {!ledger.entries.length && <p className="px-5 py-4 text-sm text-ink-400">No players bought yet — the full purse is available.</p>}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 border-t border-white/10 bg-lime-glow/[0.06] px-4 py-3.5 sm:gap-x-4 sm:px-5">
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold sm:text-base"><Wallet className="h-4 w-4 shrink-0 text-lime-glow" /> Remaining</span>
          {/* Total paid out, next to what's left. */}
          <span className="w-[4.75rem] text-right text-xs text-ink-400 sm:w-28 sm:text-sm">−{money(ledger.spent, currency)}</span>
          <span className="w-[4.75rem] text-right font-display text-base font-black text-lime-glow tabular sm:w-28 sm:text-lg">{money(ledger.remaining, currency)}</span>
        </div>
      </div>
    </Card>
  )
}

function Line({ label, amount, balance }: { label: React.ReactNode; amount: React.ReactNode; balance: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 border-b border-white/5 px-4 py-2.5 last:border-b-0 sm:gap-x-4 sm:px-5">
      <span className="min-w-0">{label}</span>
      <span className="w-[4.75rem] text-right text-xs tabular sm:w-28 sm:text-sm">{amount}</span>
      <span className="w-[4.75rem] text-right text-xs font-semibold tabular sm:w-28 sm:text-sm">{balance}</span>
    </li>
  )
}
