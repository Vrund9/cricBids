export type TournamentStatus = 'DRAFT' | 'READY' | 'LIVE' | 'PAUSED' | 'COMPLETED'
export type PlayerStatus = 'AVAILABLE' | 'LIVE' | 'SOLD' | 'UNSOLD'
export type PlayerOrder = 'RANDOM' | 'CATEGORY_RANDOM' | 'SEQUENTIAL' | 'CHIT'
export type PlanName = 'FREE' | 'PRO'
import type { ThemeConfig } from './themes'

export interface Pricing {
  perExtraTeam: number
  themeUnlock: number
  auctionFee: number
  randomAuction: number
  pro: number
  freeAuctions: number
}

/** Pay-per-use: `plan` is PRO only with full access (legacy Pro, admin grant or plan code). */
export interface PlanInfo {
  plan: PlanName
  source: 'FREE' | 'TOURNAMENT' | 'SEASON_PASS' | 'PLAN_CODE'
  seasonPassUntil: string | null
  limits: {
    maxTeams: number
    includedTeams: number
    teamCap: number
    maxPlayers: number
    remoteBidding: boolean
    customTheme: boolean
    hideBranding: boolean
    auctionFeeDue: boolean
    randomAuction: boolean
  }
  purchases: { extraTeams: number; themeUnlocked: boolean; auctionFeePaid: boolean; randomUnlocked: boolean }
  sequence: number
  pricing: Pricing
  billingMode: 'demo' | 'disabled'
}

export interface User {
  id: string
  name: string
  email: string
  avatarUrl?: string | null
  createdAt: string
  seasonPassUntil?: string | null
  /** False for Google-only accounts that haven't set a password yet. */
  hasPassword?: boolean
  /** Platform admin — can open /admin. */
  isAdmin?: boolean
  /** Earned from feedback, spent as a discount */
  rewardPoints?: number
  /** Everything unlocked via a plan code */
  fullAccess?: boolean
  /** Guided tours finished or skipped on any device */
  toursSeen?: string[]
  /** Auctions this account has ever created */
  auctionsCreated?: number
  /** Teams this account owns (a login the organiser created). Owner-only accounts get the owner area. */
  ownerTeams?: number
  /** Signed in with an organiser's temporary password: must choose their own first */
  mustChangePassword?: boolean
  /** Show sold prices on the shareable result images */
  posterPrices?: boolean
}

export interface IncrementTier {
  from: number
  step: number
}

/** `checkbox`: tick any of the options; `radio`: every option shown, pick one. `image` is a picture the organiser shows in the form (e.g. a payment QR code), not a question; `upload` is a picture the player sends, seen only by the organiser. */
export type FieldType = 'text' | 'textarea' | 'number' | 'tel' | 'email' | 'select' | 'radio' | 'checkbox' | 'photo' | 'image' | 'upload'

export interface RegField {
  key: string
  label: string
  type: FieldType
  required: boolean
  enabled: boolean
  options?: string[]
  builtin?: boolean
  locked?: boolean
  /** For an `image` field: the organiser's picture */
  imageUrl?: string
}

export interface Team {
  id: string
  tournamentId: string
  name: string
  shortName: string
  color: string
  logoUrl?: string | null
  ownerName?: string | null
  purse: number
  bidToken: string
  sortOrder: number
  squadSize?: number
  maxBid?: number
  /** Logins that can see this team's owner area (organiser view only) */
  owners?: TeamOwnerLogin[]
}

export interface TeamOwnerLogin {
  id: string
  email: string
  name: string
  createdAt: string
  /** Still on the temporary password the organiser gave them */
  pendingFirstLogin: boolean
}

export interface Player {
  id: string
  /** The player's profile (e.g. CricHeroes), when the organiser links names to it — sent with results */
  profileUrl?: string | null
  tournamentId: string
  serial: number
  name: string
  role: string
  /** The role as the sheet wrote it ("WK BAT"), when it differs from `role` */
  roleLabel?: string | null
  category?: string | null
  battingStyle?: string | null
  bowlingStyle?: string | null
  phone?: string | null
  email?: string | null
  city?: string | null
  age?: number | null
  photoUrl?: string | null
  basePrice?: number | null
  extra?: Record<string, string> | null
  approved: boolean
  source: 'EXCEL' | 'FORM' | 'MANUAL'
  status: PlayerStatus
  soldTeamId?: string | null
  soldPrice?: number | null
  soldAt?: string | null
  /** Kept by a team before the auction */
  retained?: boolean
  createdAt: string
}

export interface TournamentSummary {
  id: string
  name: string
  slug: string
  logoUrl?: string | null
  venue?: string | null
  auctionDate?: string | null
  currency: string
  status: TournamentStatus
  plan: PlanName
  setupComplete: boolean
  registrationOpen: boolean
  playerOrder: PlayerOrder
  liveToken: string
  updatedAt: string
  teams: number
  players: number
  sold: number
  totalSpent: number
}

export interface Tournament {
  id: string
  name: string
  slug: string
  logoUrl?: string | null
  description?: string | null
  venue?: string | null
  auctionDate?: string | null
  currency: string
  status: TournamentStatus
  teamPurse: number
  basePrice: number
  bidIncrements: IncrementTier[]
  categoryBasePrices?: Record<string, number> | null
  /** Players are grouped into categories (A, B, C…) */
  useCategories: boolean
  /** The categories on offer when `useCategories` is on */
  categoryList: string[]
  minSquad: number
  maxSquad: number
  playerOrder: PlayerOrder
  bidTimerSec: number
  setupComplete: boolean
  registrationOpen: boolean
  registrationToken: string
  registrationFields: RegField[]
  requireApproval: boolean
  /** Photo upload link; null until the organiser first opens it. */
  photoToken: string | null
  liveToken: string
  remoteBidding: boolean
  plan: PlanName
  theme?: ThemeConfig | null
  planInfo: PlanInfo
  /** Player-list columns and big-screen details */
  display: DisplaySettings
  teams: Team[]
  stats: {
    players: number
    approved: number
    pendingApproval: number
    fromForm: number
    fromExcel: number
    sold: number
    unsold: number
    available: number
  }
  categories: { name: string; count: number }[]
}

export interface PublicPlayer {
  id: string
  /** The player's profile (e.g. CricHeroes), when the organiser links names to it */
  profileUrl?: string | null
  serial: number
  name: string
  role: string
  /** The role as the sheet wrote it ("WK BAT"), when it differs from `role` */
  roleLabel?: string | null
  category?: string | null
  battingStyle?: string | null
  bowlingStyle?: string | null
  city?: string | null
  age?: number | null
  photoUrl?: string | null
  basePrice?: number | null
  status: PlayerStatus
  soldTeamId?: string | null
  soldPrice?: number | null
  soldAt?: string | null
  /** Kept by a team before the auction */
  retained?: boolean
  /** The details the organiser chose for the big screen (only on the player up for auction) */
  details?: ScreenDetail[]
}

export interface ScreenDetail {
  key: string
  label: string
  value: string
  /** For a numeric column: the scale its scores are out of (5, 10 or 100) */
  max?: number
}

/** Player-list columns and big-screen details. Keys: a built-in field, or `x:<column heading>` from the Excel/form. */
export interface DisplaySettings {
  listColumns: string[]
  screenFields: string[]
  /** Which parts of the big screen and projector are shown */
  screen: ScreenParts
  /** The organiser's own names for fields, by key */
  labels: Record<string, string>
  /** The sheet column (`x:<heading>`) with each player's profile link; their name opens it. Null: plain names. */
  nameLink: string | null
}

export type ScreenPart = 'photo' | 'number' | 'badges' | 'basePrice' | 'purses' | 'bids' | 'recentBuys' | 'ticker' | 'timer' | 'viewers' | 'soldOverlay' | 'intro' | 'qr'
export type ScreenParts = Record<ScreenPart, boolean>

export interface SnapshotTeam {
  id: string
  name: string
  shortName: string
  color: string
  logoUrl?: string | null
  ownerName?: string | null
  purse: number
  spent: number
  squadSize: number
  maxBid: number
  canBid: boolean
}

export interface BidEntry {
  id: string
  teamId: string
  amount: number
  source: 'AUCTIONEER' | 'REMOTE'
  createdAt: string
}

export interface AuctionEvent {
  type: 'STARTED' | 'NEXT' | 'BID' | 'SOLD' | 'UNSOLD' | 'UNDO' | 'REOPEN' | 'ROUND_END' | 'PAUSED' | 'RESUMED' | 'REAUCTION' | 'COMPLETED'
  at: number
  playerId?: string
  teamId?: string
  teamName?: string
  name?: string
  amount?: number
  unsold?: number
  count?: number
  source?: string
}

export interface Snapshot {
  serverTime: number
  version: number
  tournament: {
    id: string
    name: string
    logoUrl?: string | null
    venue?: string | null
    auctionDate?: string | null
    currency: string
    status: TournamentStatus
    teamPurse: number
    basePrice: number
    minSquad: number
    maxSquad: number
    bidTimerSec: number
    remoteBidding: boolean
    playerOrder: PlayerOrder
    liveToken: string
    plan: PlanName
    theme: ThemeConfig
    /** Parts of the big screen the organiser has switched on (older snapshots: all on) */
    screen?: ScreenParts
  }
  round: number
  current: null | {
    player: PublicPlayer
    basePrice: number
    currentBid: number | null
    leadingTeamId: string | null
    nextBid: number | null
    timerEndsAt: string | null
    bids: BidEntry[]
  }
  teams: SnapshotTeam[]
  counts: { total: number; available: number; sold: number; unsold: number; live: number; queue: number; bids: number }
  totalSpent: number
  /** Chit mode only: serial numbers still in the bowl. Null in every other mode. */
  chits: number[] | null
  sold: PublicPlayer[]
  topBuys: PublicPlayer[]
  lastEvent: AuctionEvent | null
}

// ───────────── Team owner area ─────────────

/** What a team owner sees of the tournament (no contact details or private links). */
export type OwnerTournament = Pick<
  Tournament,
  'id' | 'name' | 'status' | 'venue' | 'auctionDate' | 'logoUrl' | 'currency' | 'teamPurse' | 'basePrice' | 'categoryBasePrices' | 'minSquad' | 'maxSquad' | 'useCategories' | 'categoryList' | 'playerOrder' | 'liveToken'
>
export type OwnerTeam = Pick<Team, 'id' | 'name' | 'shortName' | 'color' | 'logoUrl' | 'ownerName' | 'purse' | 'sortOrder' | 'squadSize' | 'maxBid'>
export type OwnerPlayer = Pick<
  Player,
  'id' | 'serial' | 'name' | 'role' | 'roleLabel' | 'category' | 'battingStyle' | 'bowlingStyle' | 'age' | 'city' | 'photoUrl' | 'basePrice' | 'status' | 'soldTeamId' | 'soldPrice' | 'soldAt' | 'retained' | 'approved'
> & {
  /** Everything from the organiser's sheet or form except contact details, labelled as on the big screen */
  details?: ScreenDetail[]
  /** The player's profile (e.g. CricHeroes), when the organiser links names to it */
  profileUrl?: string | null
}

/** The price range a team plans to buy a shortlisted player in; either end may be open. */
export interface ShortlistRange {
  min: number | null
  max: number | null
}

export interface OwnerView {
  tournament: OwnerTournament
  teamId: string
  teams: OwnerTeam[]
  players: OwnerPlayer[]
  /** Player ids, in the order they were shortlisted */
  shortlist: string[]
  /** Planned price ranges, by player id (only players with a range set) */
  ranges: Record<string, ShortlistRange>
}

export interface OwnedTeamSummary extends Pick<Team, 'id' | 'name' | 'shortName' | 'color' | 'logoUrl' | 'purse'> {
  squadSize: number
  shortlisted: number
  tournament: Pick<Tournament, 'id' | 'name' | 'status' | 'venue' | 'auctionDate' | 'logoUrl' | 'currency' | 'maxSquad'>
}
