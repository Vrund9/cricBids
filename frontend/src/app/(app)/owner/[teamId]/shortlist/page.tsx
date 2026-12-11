'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Star } from 'lucide-react'
import { basePriceOf } from '@/components/team-squad'
import { Card, EmptyState } from '@/components/ui'
import { exportOwnerList } from '@/lib/excel'
import { moneyShort } from '@/lib/format'
import { useOwnerColumns } from '@/lib/owner-columns'
import type { OwnerPlayer } from '@/lib/types'
import { useOwner } from '../frame'
import { ColumnsMenu, ExportButtons } from '../list-tools'
import { PlayerRow } from '../player-row'

/**
 * The players this team is targeting, split into who is still to come and who has gone.
 * Private to the team's owners — the organiser never sees it.
 */
export default function OwnerShortlistPage() {
  const { view, team, shortlist, toggle, ranges, setRange } = useOwner()
  const t = view.tournament
  const byId = useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players])
  const teams = useMemo(() => new Map(view.teams.map((x) => [x.id, x])), [view.teams])
  const picked = [...shortlist].map((id) => byId.get(id)).filter(Boolean) as OwnerPlayer[]
  const cols = useOwnerColumns(team.id, view.players)
  const toCome = picked.filter((p) => p.status !== 'SOLD')
  const got = picked.filter((p) => p.status === 'SOLD' && p.soldTeamId === team.id)
  const lost = picked.filter((p) => p.status === 'SOLD' && p.soldTeamId !== team.id)
  // Planned spend on who's still to come: the top of each player's range, or their base price without one.
  const budget = toCome.reduce((a, p) => a + (ranges[p.id]?.max ?? ranges[p.id]?.min ?? basePriceOf(p, t)), 0)
  const planned = toCome.filter((p) => ranges[p.id]).length

  if (!picked.length) {
    return (
      <EmptyState
        icon={<Star className="h-6 w-6" />}
        title="No players shortlisted yet"
        action={<Link href={`/owner/${team.id}/players`} className="text-sm font-semibold text-lime-glow">Browse players</Link>}
      >
        Tap the ☆ next to a player to add them here, then tap the player to set the price range you plan to buy them in. Your shortlist is private to your team — the organiser and other teams can’t see it.
      </EmptyState>
    )
  }

  const row = (p: OwnerPlayer) => (
    <PlayerRow key={p.id} p={p} base={basePriceOf(p, t)} currency={t.currency} soldTo={p.soldTeamId ? teams.get(p.soldTeamId) : undefined} mine={p.soldTeamId === team.id} on onToggle={() => toggle(p)} range={ranges[p.id]} onRange={(r) => setRange(p, r)} columns={cols.columns} />
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <ColumnsMenu all={cols.all} chosen={cols.chosen} onToggle={cols.toggle} onShowAll={cols.showAll} onReset={cols.reset} />
        <ExportButtons
          pdfHref={`/owner-report/${team.id}?list=shortlist`}
          onExcel={() => exportOwnerList('shortlist', picked, { tournament: t, team, teams: view.teams, ranges, basePrice: (p) => basePriceOf(p, t) })}
        />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Summary label="Still to come" value={String(toCome.length)} />
        <Summary label="Bought" value={String(got.length)} tone="text-lime-glow" />
        <Summary
          label={planned ? 'Planned spend' : 'Base price of the rest'}
          value={moneyShort(budget, t.currency)}
          tone={budget > team.purse ? 'text-rose-hot' : 'text-gold'}
          hint={`Purse left ${moneyShort(team.purse, t.currency)}${planned ? ` · ${planned} with a range` : ''}`}
        />
      </div>
      <Section title="Still to come" count={toCome.length}>{toCome.map(row)}</Section>
      {got.length > 0 && <Section title="Bought by your team" count={got.length}>{got.map(row)}</Section>}
      {lost.length > 0 && <Section title="Went to other teams" count={lost.length}>{lost.map(row)}</Section>}
      <p className="text-center text-xs text-ink-400">Only your team’s owners can see this shortlist.</p>
    </div>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <h2 className="border-b border-white/5 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-ink-400">{title} ({count})</h2>
      {count ? <ul className="divide-y divide-white/5">{children}</ul> : <p className="p-6 text-center text-sm text-ink-400">Nobody here.</p>}
    </Card>
  )
}

function Summary({ label, value, tone, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-ink-400">{label}</p>
      <p className={`mt-1 font-display text-2xl font-bold tabular ${tone ?? ''}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-ink-400">{hint}</p>}
    </Card>
  )
}
