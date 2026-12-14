'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { asScore, categoryOf, isCategoryDetail } from './display'
import type { OwnerPlayer } from './types'

/**
 * The details a team owner chooses to see for each player in their lists (and in their PDFs) — the owner's
 * own view, kept in their browser per team. Keys are the standard fields, or a detail key from the
 * organiser's sheet (`x:<heading>`).
 */
export const OWNER_BUILTINS = [
  { key: 'category', label: 'Category' },
  { key: 'battingStyle', label: 'Batting' },
  { key: 'bowlingStyle', label: 'Bowling' },
  { key: 'age', label: 'Age' },
  { key: 'city', label: 'City' },
] as const

const DEFAULT_COLUMNS = OWNER_BUILTINS.map((c) => c.key as string)

export interface OwnerColumn {
  key: string
  label: string
}

/** Every column available for these players: the standard fields, then each sheet detail in the organiser's order. */
export function ownerColumns(players: OwnerPlayer[]): OwnerColumn[] {
  const extra = new Map<string, string>()
  // A sheet "Category" column is the Category column itself, not a second one.
  for (const p of players) for (const d of p.details ?? []) if (!extra.has(d.key) && !isCategoryDetail(d)) extra.set(d.key, d.label)
  return [...OWNER_BUILTINS, ...[...extra].map(([key, label]) => ({ key, label }))]
}

/** One player's value for a column, as text ("" when blank); scores read "4/5". */
export function columnValue(p: OwnerPlayer, key: string): string {
  if (key === 'category') {
    const c = categoryOf(p)
    return c ? `Cat ${c}` : ''
  }
  if (key === 'age') return p.age ? `${p.age} yrs` : ''
  if (key === 'bowlingStyle') return p.bowlingStyle && p.bowlingStyle !== 'Does not bowl' ? p.bowlingStyle : ''
  if (key === 'battingStyle' || key === 'city') return (p[key] ?? '').trim()
  const d = p.details?.find((x) => x.key === key)
  if (!d) return ''
  const s = asScore(d.value, d.max)
  return s ? `${s.n}/${s.max}` : d.value
}

const storageKey = (teamId: string) => `bidwicket.owner.columns.${teamId}`

/** Read the owner's saved columns (browser storage can be unavailable: then the defaults apply). */
export function savedColumns(teamId: string): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(teamId)) ?? 'null')
    if (Array.isArray(raw) && raw.every((k) => typeof k === 'string')) return raw
  } catch {}
  return DEFAULT_COLUMNS
}

/** The owner's chosen columns for a team, limited to the ones these players have. */
export function useOwnerColumns(teamId: string, players: OwnerPlayer[]) {
  const all = useMemo(() => ownerColumns(players), [players])
  const [chosen, setChosen] = useState<string[]>(DEFAULT_COLUMNS)
  useEffect(() => setChosen(savedColumns(teamId)), [teamId])
  const save = useCallback(
    (next: string[]) => {
      setChosen(next)
      try {
        localStorage.setItem(storageKey(teamId), JSON.stringify(next))
      } catch {}
    },
    [teamId],
  )
  // Shown in the menu's order, so the list reads the same way as the menu.
  const columns = useMemo(() => all.filter((c) => chosen.includes(c.key)), [all, chosen])
  const toggle = (key: string) => save(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key])
  return { all, columns, chosen, toggle, showAll: () => save(all.map((c) => c.key)), reset: () => save(DEFAULT_COLUMNS) }
}

/** The Players tab's filters, shared with its PDF so the PDF lists exactly what the owner was looking at. */
export type StatusFilter = 'all' | 'available' | 'sold' | 'unsold'

export function filterPlayers(players: OwnerPlayer[], { q, role, status }: { q: string; role: string | null; status: StatusFilter }, normRole: (r: string) => string) {
  const needle = q.trim().toLowerCase()
  return players.filter(
    (p) =>
      (!role || normRole(p.role) === role) &&
      (status === 'all' || (status === 'available' ? p.status === 'AVAILABLE' || p.status === 'LIVE' : status === 'sold' ? p.status === 'SOLD' : p.status === 'UNSOLD')) &&
      (!needle || p.name.toLowerCase().includes(needle) || String(p.serial) === needle || (p.city ?? '').toLowerCase().includes(needle)),
  )
}
