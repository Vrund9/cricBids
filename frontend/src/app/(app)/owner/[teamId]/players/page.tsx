'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { ROLE_LABEL, ROLES, normRole, type Role } from '@/components/squad'
import { basePriceOf } from '@/components/team-squad'
import { Card, Input } from '@/components/ui'
import { roleMeta } from '@/lib/format'
import type { OwnerPlayer } from '@/lib/types'
import { cn } from '@/lib/cn'
import { useOwner } from '../frame'
import { PlayerRow } from '../player-row'

const STATUSES = [
  { key: 'all', label: 'All' },
  { key: 'available', label: 'Available' },
  { key: 'sold', label: 'Sold' },
  { key: 'unsold', label: 'Unsold' },
] as const
type StatusFilter = (typeof STATUSES)[number]['key']

const matchesStatus = (p: OwnerPlayer, f: StatusFilter) =>
  f === 'all' || (f === 'available' ? p.status === 'AVAILABLE' || p.status === 'LIVE' : f === 'sold' ? p.status === 'SOLD' : p.status === 'UNSOLD')

/** Every player in the auction with all the organiser's details, and a star to shortlist the ones this team is targeting. */
export default function OwnerPlayersPage() {
  const { view, team, shortlist, toggle, ranges, setRange } = useOwner()
  const [q, setQ] = useState('')
  const [role, setRole] = useState<Role | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const teams = useMemo(() => new Map(view.teams.map((t) => [t.id, t])), [view.teams])
  const t = view.tournament

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return view.players.filter(
      (p) =>
        (!role || normRole(p.role) === role) &&
        matchesStatus(p, status) &&
        (!needle || p.name.toLowerCase().includes(needle) || String(p.serial) === needle || (p.city ?? '').toLowerCase().includes(needle)),
    )
  }, [view.players, q, role, status])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input className="pl-9" placeholder="Search by name, number or city" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
        </div>
        <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="radiogroup" aria-label="Status">
          {STATUSES.map((s) => (
            <button key={s.key} role="radio" aria-checked={status === s.key} onClick={() => setStatus(s.key)} className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition', status === s.key ? 'bg-white/10 text-white' : 'text-ink-400 hover:text-white')}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        <RoleChip active={!role} onClick={() => setRole(null)}>All roles <span className="text-ink-400">{view.players.length}</span></RoleChip>
        {ROLES.map((r) => (
          <RoleChip key={r} active={role === r} onClick={() => setRole(r)} color={roleMeta(r).color}>
            {ROLE_LABEL[r]}s <span className="text-ink-400">{view.players.filter((p) => normRole(p.role) === r).length}</span>
          </RoleChip>
        ))}
      </div>

      <Card className="overflow-hidden">
        {shown.length ? (
          <ul className="divide-y divide-white/5">
            {shown.map((p) => (
              <PlayerRow key={p.id} p={p} base={basePriceOf(p, t)} currency={t.currency} soldTo={p.soldTeamId ? teams.get(p.soldTeamId) : undefined} mine={p.soldTeamId === team.id} on={shortlist.has(p.id)} onToggle={() => toggle(p)} range={ranges[p.id]} onRange={(r) => setRange(p, r)} />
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
    <button onClick={onClick} aria-pressed={active} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition', active ? 'border-white/25 bg-white/10 text-white' : 'border-white/10 text-ink-300 hover:text-white')}>
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}
