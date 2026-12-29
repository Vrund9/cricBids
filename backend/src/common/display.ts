import { isUpload } from './util'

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
  /** Which parts of the big screen and projector are shown */
  screen: ScreenParts
  /** The organiser's own names for fields on screen, by key; anything not renamed gets a short automatic label */
  labels: Record<string, string>
  /** The sheet column (`x:<heading>`) holding each player's profile link (e.g. CricHeroes); their name opens it. Null: names aren't links. */
  nameLink: string | null
}

/**
 * A short screen label for a form-style column heading, so a question reads like a label:
 * "Rate your wicket keeping skills" → "WK skills", "Are you available in January ?" → "Available in January",
 * "If your availability is partial, then please let us know your available dates." → "Available dates".
 */
export function shortLabel(heading: string): string {
  let s = heading.replace(/\(.*?\)/g, ' ').replace(/[?.!:*]+/g, ' ').replace(/\s+/g, ' ').trim()
  // Forms number repeated questions ("Rate your bowling skills1"): drop a number stuck to the last word.
  s = s.replace(/([a-z])\d+$/i, '$1')
  // A condition followed by the actual ask: keep the ask ("If …, then please tell us your dates" → the dates).
  if (/^if\b/i.test(s) && s.includes(',')) s = s.slice(s.lastIndexOf(',') + 1).trim()
  s = s
    .replace(/^(then\s+)?(please\s+)?(kindly\s+)?(let us know|tell us|mention|enter|share|provide|select|choose|give|write|add|specify)\s+/i, '')
    .replace(/^(how would you |please )?(rate|rating of)\s+/i, '')
    .replace(/^(what is|what's|what are|which is|which are|do you have|have you|are you|is your|are your)\s+/i, '')
    .replace(/^(your|the)\s+/i, '')
    .replace(/\bwicket[\s-]?keeping\b|\bwicket[\s-]?keeper\b|\bkeeping\b/gi, 'WK')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return heading.trim().slice(0, 40)
  s = s.charAt(0).toUpperCase() + s.slice(1)
  return s.length > 40 ? `${s.slice(0, 39).trimEnd()}…` : s
}

/**
 * On/off switches for the big screen and projector. Every part is on unless the organiser turns it off,
 * except `qr` (show link details as scannable QR codes), which a client has to ask for.
 */
export const SCREEN_PARTS = ['photo', 'number', 'badges', 'basePrice', 'purses', 'bids', 'recentBuys', 'ticker', 'timer', 'viewers', 'soldOverlay', 'intro', 'qr'] as const
export type ScreenParts = Record<(typeof SCREEN_PARTS)[number], boolean>
const ALL_ON = { ...(Object.fromEntries(SCREEN_PARTS.map((k) => [k, true])) as ScreenParts), qr: false }

function cleanParts(raw: unknown, base: ScreenParts): ScreenParts {
  const out = { ...base }
  if (raw && typeof raw === 'object') for (const k of SCREEN_PARTS) if (typeof (raw as Record<string, unknown>)[k] === 'boolean') out[k] = (raw as Record<string, boolean>)[k]
  return out
}

export const EXTRA_PREFIX = 'x:'

export const LIST_BUILTINS = ['role', 'category', 'phone', 'email', 'city', 'age', 'battingStyle', 'bowlingStyle', 'status'] as const
/** Public-safe built-ins. Role and category already show as badges; contact details never go on a screen. */
export const SCREEN_BUILTINS = ['battingStyle', 'bowlingStyle', 'age', 'city'] as const

const SCREEN_LABELS: Record<(typeof SCREEN_BUILTINS)[number], string> = { battingStyle: 'Batting', bowlingStyle: 'Bowling', age: 'Age', city: 'City' }

export const DEFAULT_DISPLAY: DisplaySettings = {
  listColumns: ['role', 'category', 'phone', 'status'],
  screenFields: [...SCREEN_BUILTINS],
  screen: ALL_ON,
  labels: {},
  nameLink: null,
}

/** A valid name-link column: an extra column key, or null to turn it off. Anything else keeps `base`. */
function cleanNameLink(raw: unknown, base: string | null): string | null {
  if (raw === null) return null
  if (typeof raw === 'string' && raw.startsWith(EXTRA_PREFIX) && raw.length > EXTRA_PREFIX.length && raw.length <= 130) return raw
  return base
}

/** A cell that is a web link ("https://…" or "www.…"), as a full URL. Mirrors asLink in frontend/src/lib/display.ts. */
export function asLink(value: unknown): string | null {
  const v = String(value ?? '').trim()
  if (/^https?:\/\/\S+$/i.test(v)) return v
  if (/^www\.\S+\.\S+$/i.test(v)) return `https://${v}`
  return null
}

/** The player's profile link from the organiser's chosen column, if they have one. */
export function profileUrl(extra: unknown, nameLink: string | null): string | null {
  if (!nameLink || !extra || typeof extra !== 'object') return null
  const value = (extra as Record<string, unknown>)[nameLink.slice(EXTRA_PREFIX.length)]
  return isUpload(value) ? null : asLink(value)
}

/** Renamed labels: valid keys only, trimmed to 40 characters; an empty name removes the rename. */
function cleanLabels(raw: unknown, base: Record<string, string>): Record<string, string> {
  const out = { ...base }
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k.startsWith(EXTRA_PREFIX) ? k.length > EXTRA_PREFIX.length && k.length <= 130 : (SCREEN_BUILTINS as readonly string[]).includes(k))) continue
    const name = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 40) : ''
    if (name) out[k] = name
    else delete out[k]
  }
  if (Object.keys(out).length > 60) return base
  return out
}

const MAX_FIELDS = 30

function clean(keys: unknown, builtins: readonly string[]) {
  if (!Array.isArray(keys)) return null
  const out: string[] = []
  for (const k of keys) {
    if (typeof k !== 'string') continue
    const key = k.startsWith(EXTRA_PREFIX) ? EXTRA_PREFIX + k.slice(EXTRA_PREFIX.length).slice(0, 120) : k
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
    screen: cleanParts(d.screen, ALL_ON),
    labels: cleanLabels(d.labels, {}),
    nameLink: cleanNameLink(d.nameLink, null),
  }
}

/** Merge a change from the organiser into the stored settings. */
export function mergeDisplay(stored: unknown, patch: Partial<Record<keyof DisplaySettings, unknown>>): DisplaySettings {
  const cur = displayOf(stored)
  return {
    listColumns: clean(patch.listColumns, LIST_BUILTINS) ?? cur.listColumns,
    screenFields: clean(patch.screenFields, SCREEN_BUILTINS) ?? cur.screenFields,
    // Only the switches sent are changed; the rest keep their saved value.
    screen: cleanParts(patch.screen, cur.screen),
    labels: cleanLabels(patch.labels, cur.labels),
    nameLink: cleanNameLink(patch.nameLink, cur.nameLink),
  }
}

export interface ScreenDetail {
  key: string
  label: string
  value: string
  /** For a numeric column: the scale its scores are out of (5, 10 or 100), read from every player's value */
  max?: number
}

/**
 * The scale each numeric extra column is rated on, from the highest value any player has: a client rating
 * skills 1–5 gets bars out of 5, not 10. Columns that aren't all numbers get no scale.
 */
export function columnScales(players: { extra: unknown }[], fields: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const key of fields) {
    if (!key.startsWith(EXTRA_PREFIX)) continue
    const heading = key.slice(EXTRA_PREFIX.length)
    let top = 0
    let numeric = true
    for (const p of players) {
      const v = String(((p.extra ?? {}) as Record<string, unknown>)[heading] ?? '').trim()
      if (!v) continue
      if (!/^\d+(\.\d+)?$/.test(v)) {
        numeric = false
        break
      }
      top = Math.max(top, Number(v))
    }
    const scale = top <= 5 ? 5 : top <= 10 ? 10 : top <= 100 ? 100 : 0
    if (numeric && top > 0 && scale) out[key] = scale
  }
  return out
}

type ScreenPlayer = { battingStyle?: string | null; bowlingStyle?: string | null; age?: number | null; city?: string | null; extra?: unknown }

/** The chosen details for one player, in the organiser's order, skipping blanks. Only these ever reach a public screen. */
export function screenDetails(p: ScreenPlayer, fields: string[], scales: Record<string, number> = {}, labels: Record<string, string> = {}): ScreenDetail[] {
  const extra = (p.extra && typeof p.extra === 'object' ? p.extra : {}) as Record<string, unknown>
  const out: ScreenDetail[] = []
  for (const key of fields) {
    let label: string
    let value: unknown
    if (key.startsWith(EXTRA_PREFIX)) {
      const heading = key.slice(EXTRA_PREFIX.length)
      value = extra[heading]
      // Pictures players upload (payment proof, IDs) are for the organiser only: never on a screen or for team owners.
      if (isUpload(value)) continue
      label = labels[key] || shortLabel(heading)
    } else {
      label = labels[key] || SCREEN_LABELS[key as keyof typeof SCREEN_LABELS]
      value = p[key as keyof ScreenPlayer]
      if (key === 'bowlingStyle' && value === 'Does not bowl') continue
      if (key === 'age' && value) value = `${value} yrs`
    }
    const text = value === null || value === undefined ? '' : String(value).trim()
    // Long answers (availability notes and the like) are kept whole up to 300 characters; screens wrap them.
    if (label && text) out.push({ key, label, value: text.slice(0, 300), ...(scales[key] && { max: scales[key] }) })
  }
  return out
}
