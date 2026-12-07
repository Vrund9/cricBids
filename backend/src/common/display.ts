/**
 * What the organiser chooses to show, per tournament:
 *  - `listColumns`: columns in their own player list (any field, including phone and email).
 *  - `screenFields`: details shown about the player on the big screen, projector and bidding phones.
 *
 * Keys are a built-in field name, or `x:<column heading>` for a column kept from the Excel
 * upload or the registration form (stored in `Player.extra`).
 */
export interface DisplaySettings {
  listColumns: string[]
  screenFields: string[]
}

export const EXTRA_PREFIX = 'x:'

export const LIST_BUILTINS = ['role', 'category', 'phone', 'email', 'city', 'age', 'battingStyle', 'bowlingStyle', 'status'] as const
/** Public-safe built-ins. Role and category already show as badges; contact details never go on a screen. */
export const SCREEN_BUILTINS = ['battingStyle', 'bowlingStyle', 'age', 'city'] as const

const SCREEN_LABELS: Record<(typeof SCREEN_BUILTINS)[number], string> = { battingStyle: 'Batting', bowlingStyle: 'Bowling', age: 'Age', city: 'City' }

export const DEFAULT_DISPLAY: DisplaySettings = {
  listColumns: ['role', 'category', 'phone', 'status'],
  screenFields: [...SCREEN_BUILTINS],
}

const MAX_FIELDS = 30

function clean(keys: unknown, builtins: readonly string[]) {
  if (!Array.isArray(keys)) return null
  const out: string[] = []
  for (const k of keys) {
    if (typeof k !== 'string') continue
    const key = k.startsWith(EXTRA_PREFIX) ? EXTRA_PREFIX + k.slice(EXTRA_PREFIX.length).slice(0, 60) : k
    if (key.startsWith(EXTRA_PREFIX) ? key.length > EXTRA_PREFIX.length : builtins.includes(key)) {
      if (!out.includes(key)) out.push(key)
    }
    if (out.length >= MAX_FIELDS) break
  }
  return out
}

/** The stored settings with defaults filled in and anything invalid dropped. */
export function displayOf(raw: unknown): DisplaySettings {
  const d = (raw ?? {}) as Partial<Record<keyof DisplaySettings, unknown>>
  return {
    listColumns: clean(d.listColumns, LIST_BUILTINS) ?? DEFAULT_DISPLAY.listColumns,
    screenFields: clean(d.screenFields, SCREEN_BUILTINS) ?? DEFAULT_DISPLAY.screenFields,
  }
}

/** Merge a change from the organiser into the stored settings. */
export function mergeDisplay(stored: unknown, patch: Partial<Record<keyof DisplaySettings, unknown>>): DisplaySettings {
  const cur = displayOf(stored)
  return {
    listColumns: clean(patch.listColumns, LIST_BUILTINS) ?? cur.listColumns,
    screenFields: clean(patch.screenFields, SCREEN_BUILTINS) ?? cur.screenFields,
  }
}

export interface ScreenDetail {
  key: string
  label: string
  value: string
}

type ScreenPlayer = { battingStyle?: string | null; bowlingStyle?: string | null; age?: number | null; city?: string | null; extra?: unknown }

/** The chosen details for one player, in the organiser's order, skipping blanks. Only these ever reach a public screen. */
export function screenDetails(p: ScreenPlayer, fields: string[]): ScreenDetail[] {
  const extra = (p.extra && typeof p.extra === 'object' ? p.extra : {}) as Record<string, unknown>
  const out: ScreenDetail[] = []
  for (const key of fields) {
    let label: string
    let value: unknown
    if (key.startsWith(EXTRA_PREFIX)) {
      label = key.slice(EXTRA_PREFIX.length)
      value = extra[label]
    } else {
      label = SCREEN_LABELS[key as keyof typeof SCREEN_LABELS]
      value = p[key as keyof ScreenPlayer]
      if (key === 'bowlingStyle' && value === 'Does not bowl') continue
      if (key === 'age' && value) value = `${value} yrs`
    }
    const text = value === null || value === undefined ? '' : String(value).trim()
    if (label && text) out.push({ key, label, value: text.slice(0, 120) })
  }
  return out
}
