'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { ROLE_LABEL, ROLES, normRole, type Role } from '@/components/squad'
import { basePriceOf } from '@/components/team-squad'
import { Card, Input } from '@/components/ui'
import { exportOwnerList } from '@/lib/excel'
import { roleMeta } from '@/lib/format'
import { filterPlayers, useOwnerColumns, type StatusFilter } from '@/lib/owner-columns'
import { cn } from '@/lib/cn'
import { useOwner } from '../frame'
import { ColumnsMenu, ExportButtons } from '../list-tools'
import { PlayerRow } from '../player-row'

const STATUSES: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'available', label: 'Available' },
  { key: 'sold', label: 'Sold' },
  { key: 'unsold', label: 'Unsold' },
]

/** Every player in the auction with all the organiser's details, and a star to shortlist the ones this team is targeting. */
export default function OwnerPlayersPage() {
  const { view, team, shortlist, toggle, ranges, setRange } = useOwner()
  const [q, setQ] = useState('')
  const [role, setRole] = useState<Role | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const teams = useMemo(() => new Map(view.teams.map((t) => [t.id, t])), [view.teams])
  const t = view.tournament
  const cols = useOwnerColumns(team.id, view.players)

  const shown = useMemo(() => filterPlayers(view.players, { q, role, status }, normRole), [view.players, q, role, status])
  // The PDF opens in a new tab and lists the same players, filtered the same way.
  const pdf = `/owner-report/${team.id}?${new URLSearchParams({ list: 'players', q, role: role ?? '', status })}`

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input className="pl-9" placeholder="Search by name, number or city" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
        </div>
        <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="radiogroup" aria-label="Status">
          {STATUSES.map((s) => (
            <button key={s.key} role="radio" aria-checked={status === s.key} onClick={() => setStatus(s.key)} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold transition', status === s.key ? 'bg-white/10 text-white' : 'text-ink-300 hover:text-white')}>
              {s.label}
            </button>
          ))}
        </div>
        <ColumnsMenu all={cols.all} chosen={cols.chosen} onToggle={cols.toggle} onShowAll={cols.showAll} onReset={cols.reset} />
        <ExportButtons
          disabled={!shown.length}
          pdfHref={pdf}
          onExcel={() => exportOwnerList('players', shown, { tournament: t, team, teams: view.teams, ranges, basePrice: (p) => basePriceOf(p, t) })}
        />
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        <RoleChip active={!role} onClick={() => setRole(null)}>All roles <span className="text-ink-300">{view.players.length}</span></RoleChip>
        {ROLES.map((r) => (
          <RoleChip key={r} active={role === r} onClick={() => setRole(r)} color={roleMeta(r).color}>
            {ROLE_LABEL[r]}s <span className="text-ink-300">{view.players.filter((p) => normRole(p.role) === r).length}</span>
          </RoleChip>
        ))}
      </div>

      <Card className="overflow-hidden">
        {shown.length ? (
          <ul className="divide-y divide-white/5">
            {shown.map((p) => (
              <PlayerRow key={p.id} p={p} base={basePriceOf(p, t)} currency={t.currency} soldTo={p.soldTeamId ? teams.get(p.soldTeamId) : undefined} mine={p.soldTeamId === team.id} on={shortlist.has(p.id)} onToggle={() => toggle(p)} range={ranges[p.id]} onRange={(r) => setRange(p, r)} columns={cols.columns} />
            ))}
          </ul>
        ) : (
          <p className="p-10 text-center text-sm text-ink-400">No players match these filters.</p>
        )}
      </Card>
    </div>
  )
}

function RoleChip({ active, onClick, color, children }: { active: boolean; onClick: () => void; color?: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', active ? 'border-white/25 bg-white/10 text-white' : 'border-white/10 text-ink-300 hover:text-white')}>
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}
