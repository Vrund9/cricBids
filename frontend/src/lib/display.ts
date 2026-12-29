import type { Player, ScreenDetail, ScreenPart, ScreenParts } from './types'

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

/**
 * A short label for a form-style heading ("Rate your wicket keeping skills" → "WK skills").
 * Mirrors shortLabel in backend/src/common/display.ts, which labels the big screen.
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

/** The name a column goes by: the organiser's rename, else a short label for sheet headings, else the field name. */
export function columnLabel(key: string, labels?: Record<string, string>) {
  if (labels?.[key]) return labels[key]
  return isExtra(key) ? shortLabel(key.slice(EXTRA_PREFIX.length)) : BUILTIN_COLUMNS.find((c) => c.key === key)?.label ?? key
}

/** The full original heading, for hover text. */
export const columnHeading = (key: string) => (isExtra(key) ? key.slice(EXTRA_PREFIX.length) : columnLabel(key))

/** "Partially (Please note that…)" → "Partially": the short answer for one-line display; the full text goes in hover text. */
export function briefValue(value: string) {
  const brief = value.replace(/\s*\(.*\)\s*$/s, '').trim()
  return brief && brief.length < value.length ? brief : value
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
export function asScore(value: string, scale?: number): { n: number; max: number } | null {
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+))?$/)
  if (!m) return null
  const n = Number(m[1])
  // "4/5" says its own scale; otherwise the column's scale from the server, else out of 10 (or 100 above that).
  const max = m[2] ? Number(m[2]) : scale ?? (n <= 10 ? 10 : n <= 100 ? 100 : 0)
  return max && n <= max ? { n, max } : null
}

/** Every switch for the big screen and projector, grouped as the settings page shows them. */
export const SCREEN_PART_GROUPS: { title: string; parts: { key: ScreenPart; label: string; hint: string }[] }[] = [
  {
    title: 'Player card',
    parts: [
      { key: 'photo', label: 'Player photo', hint: 'The big photo of the player up for auction' },
      { key: 'number', label: 'Player number', hint: 'The large #number badge' },
      { key: 'badges', label: 'Role & category', hint: 'Batsman, Bowler… and Cat A/B/C' },
      { key: 'basePrice', label: 'Base price', hint: 'Shown under the player’s details' },
      { key: 'qr', label: 'Links', hint: 'Web links (e.g. a CricHeroes profile) show under Player info — as a QR code people can scan, or as the link itself' },
    ],
  },
  {
    title: 'Around the auction',
    parts: [
      { key: 'purses', label: 'Team purses', hint: 'Every team’s purse and squad count across the top' },
      { key: 'bids', label: 'Bidding list', hint: 'Who bid what on the current player' },
      { key: 'recentBuys', label: 'Recent buys', hint: 'The last few players sold' },
      { key: 'ticker', label: 'Sales ticker', hint: 'The scrolling strip of sales at the bottom' },
      { key: 'timer', label: 'Bid countdown', hint: 'The timer beside the current bid' },
      { key: 'viewers', label: 'Watching count', hint: 'How many people have the live link open' },
    ],
  },
  {
    title: 'Animations',
    parts: [
      { key: 'soldOverlay', label: 'SOLD / UNSOLD celebration', hint: 'Full-screen moment when the hammer falls' },
      { key: 'intro', label: 'New player intro', hint: 'The role splash when the next player comes up' },
    ],
  },
]

/** The saved switches, with anything missing treated as on — except QR codes, which are off unless asked for. */
export function screenParts(parts?: Partial<ScreenParts> | null): ScreenParts {
  const all = Object.fromEntries(SCREEN_PART_GROUPS.flatMap((g) => g.parts.map((p) => [p.key, p.key !== 'qr']))) as ScreenParts
  return { ...all, ...(parts ?? {}) }
}

/** A detail value that is a web link ("https://…" or "www.…"), as a full URL. */
export function asLink(value: string): string | null {
  const v = value.trim()
  if (/^https?:\/\/\S+$/i.test(v)) return v
  if (/^www\.\S+\.\S+$/i.test(v)) return `https://${v}`
  return null
}

/** A sheet column that holds a batting or bowling type ("Please mention your batting type", "Bowler Type"). */
export const isStyleHeading = (heading: string) => /\b(bat|batting|batsman|batter|bowl|bowler|bowling)\b.*\b(type|style|hand|arm)\d*\b|\b(type|style) of (bat|batting|bowl|bowling)/i.test(heading)

/** An answer that reads as a batting or bowling type ("Right Hand Batsman", "Left-arm spin"), whatever the column is called. */
const isStyleValue = (value: string) => /^\s*(right|left)[\s-]*(hand|handed|arm)\b/i.test(value)

/**
 * Where each chosen detail goes on the big screen: the player card keeps the player's cricket (batting and
 * bowling type, and scores like skill ratings); links get their own section under Player info (as QR codes
 * or plain addresses, per the organiser's setting); everything else — availability, department… — goes in
 * the Player info panel beside the bidding.
 */
export function splitDetails(details: ScreenDetail[]) {
  const isLink = (d: ScreenDetail) => !!asLink(d.value)
  const onCard = (d: ScreenDetail) =>
    !isLink(d) && (d.key === 'battingStyle' || d.key === 'bowlingStyle' || !!asScore(d.value, d.max) || (isExtra(d.key) && (isStyleHeading(d.key.slice(EXTRA_PREFIX.length)) || isStyleValue(d.value))))
  // A sheet's own "Category" column is shown as the card's category badge, never as a detail.
  const rest = details.filter((d) => !isCategoryDetail(d))
  return {
    card: rest.filter(onCard),
    info: rest.filter((d) => !onCard(d) && !isLink(d)),
    links: rest.filter(isLink),
    category: details.find(isCategoryDetail)?.value.trim() || null,
  }
}

/** A detail that is the player's category: the built-in field, or a sheet column headed "Category", "Player category"… */
export const isCategoryDetail = (d: { key: string }) => d.key === 'category' || (isExtra(d.key) && /\bcategor(y|ies)\b/i.test(d.key.slice(EXTRA_PREFIX.length)))

/** An organiser-side player's category: theirs, else their answer in a sheet column headed "Category". */
export function playerCategory(p: Pick<Player, 'category' | 'extra'>) {
  if (p.category?.trim()) return p.category.trim()
  const heading = Object.keys(p.extra ?? {}).find((h) => isCategoryDetail({ key: extraKey(h) }))
  return heading ? String(p.extra?.[heading] ?? '').trim() || null : null
}

/** The category to show on a player's card: theirs, else the one from a "Category" column in the organiser's sheet. */
export function categoryOf(p: { category?: string | null; details?: ScreenDetail[] }) {
  return p.category || (p.details ? splitDetails(p.details).category : null)
}

/** A picture the player uploaded in the form (payment screenshot, ID…): organiser only. Mirrors isUpload in backend/src/common/util.ts. */
export const isUpload = (value: unknown): value is string => typeof value === 'string' && /^https?:\/\/\S+#upload$/.test(value.trim())

/** Extra columns that hold players' uploaded pictures, which can't be shown on a screen. */
export function uploadColumns(players: Pick<Player, 'extra'>[]) {
  return extraHeadings(players).filter((h) => players.some((p) => isUpload(p.extra?.[h]))).map(extraKey)
}

/** Extra columns where at least one player has a web link — the choices for linking player names. */
export function linkColumns(players: Pick<Player, 'extra'>[]) {
  return extraHeadings(players).filter((h) => players.some((p) => !isUpload(p.extra?.[h]) && asLink(String(p.extra?.[h] ?? '')))).map(extraKey)
}

/** The player's profile link from the organiser's chosen column (`nameLink`), if they have one. */
export function profileUrlOf(p: Pick<Player, 'extra'>, nameLink: string | null | undefined) {
  const value = nameLink ? p.extra?.[nameLink.slice(EXTRA_PREFIX.length)] : null
  return value && !isUpload(value) ? asLink(String(value)) : null
}

/** A link shown in little space: "cricheroes.com/…" instead of the whole address. */
export function linkLabel(url: string) {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    return u.pathname.length > 1 ? `${host}/…` : host
  } catch {
    return url
  }
}
