import type { Player } from './types'

/** Mirrors backend/src/common/display.ts. Extra columns from the Excel or form use the key `x:<heading>`. */
export const EXTRA_PREFIX = 'x:'

export const BUILTIN_COLUMNS = [
  { key: 'role', label: 'Role', screen: false },
  { key: 'category', label: 'Category', screen: false },
  { key: 'phone', label: 'Mobile', screen: false },
  { key: 'email', label: 'Email', screen: false },
  { key: 'city', label: 'City', screen: true },
  { key: 'age', label: 'Age', screen: true },
  { key: 'battingStyle', label: 'Batting', screen: true },
  { key: 'bowlingStyle', label: 'Bowling', screen: true },
  { key: 'status', label: 'Status', screen: false },
] as const

export const isExtra = (key: string) => key.startsWith(EXTRA_PREFIX)
export const extraKey = (heading: string) => EXTRA_PREFIX + heading

export function columnLabel(key: string) {
  return isExtra(key) ? key.slice(EXTRA_PREFIX.length) : BUILTIN_COLUMNS.find((c) => c.key === key)?.label ?? key
}

/** Every extra column heading across the players, in first-seen order. */
export function extraHeadings(players: Pick<Player, 'extra'>[]) {
  const seen = new Set<string>()
  for (const p of players) for (const k of Object.keys(p.extra ?? {})) seen.add(k)
  return [...seen]
}

/**
 * A detail that reads as a score (e.g. "8", "7.5/10", "85", "4/5"): its value and the scale to draw a
 * bar against — out of 10, or 100 above that, unless the cell says otherwise.
 */
export function asScore(value: string): { n: number; max: number } | null {
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+))?$/)
  if (!m) return null
  const n = Number(m[1])
  const max = m[2] ? Number(m[2]) : n <= 10 ? 10 : n <= 100 ? 100 : 0
  return max && n <= max ? { n, max } : null
}
