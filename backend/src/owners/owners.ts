import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, NotFoundException, Param, Post, Put, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { Transform } from 'class-transformer'
import { IsEmail, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator'
import { randomInt } from 'crypto'
import bcrypt from 'bcryptjs'
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt.guard'
import { PrismaService } from '../prisma/prisma.service'
import { TournamentsService } from '../tournaments/tournaments.service'
import { maxBidFor } from '../common/auction-rules'
import { columnScales, displayOf, EXTRA_PREFIX, profileUrl, screenDetails } from '../common/display'

class CreateOwnerDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string

  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string
}

/** The price range a team plans to buy a shortlisted player in; null clears that end. */
class ShortlistRangeDto {
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt({ message: 'Enter whole amounts' }) @Min(0) @Max(1_000_000_000)
  minPrice?: number | null

  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt({ message: 'Enter whole amounts' }) @Min(0) @Max(1_000_000_000)
  maxPrice?: number | null
}

/** Sheet columns owners never see: contact details, and copies of what's shown anyway (name, number, timestamp). */
const HIDDEN_HEADING = /\b(phone|mobile|whats\s?app|contact|e-?mail|address)\b|^\s*(full |player )?name\s*$|^\s*(id|sr\.?\s?no\.?|s\.?\s?no\.?|serial( no)?|timestamp)\s*$/i

/** Owners a single team can have. */
const MAX_OWNERS = 5

/** Easy to read out or type from a WhatsApp message: no 0/O, 1/l/I. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const tempPassword = () => Array.from({ length: 10 }, (_, i) => (i === 5 ? '-' : ALPHABET[randomInt(ALPHABET.length)])).join('')

/** What a team owner may see of the tournament: no contact details, bidding paddles or share tokens other than the public live link. */
const TOURNAMENT_FIELDS = {
  id: true, name: true, status: true, venue: true, auctionDate: true, logoUrl: true, currency: true, teamPurse: true,
  basePrice: true, categoryBasePrices: true, minSquad: true, maxSquad: true, useCategories: true, categoryList: true, playerOrder: true, liveToken: true,
} as const
const TEAM_FIELDS = { id: true, name: true, shortName: true, color: true, logoUrl: true, ownerName: true, purse: true, sortOrder: true } as const
const PLAYER_FIELDS = {
  id: true, serial: true, name: true, role: true, roleLabel: true, category: true, battingStyle: true, bowlingStyle: true, age: true, city: true, photoUrl: true,
  basePrice: true, status: true, soldTeamId: true, soldPrice: true, soldAt: true, retained: true, approved: true,
} as const

@Injectable()
export class OwnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tournaments: TournamentsService,
  ) {}

  // ───────────── Organiser: create and manage a team's owner logins ─────────────

  private async ownedTeam(tournamentId: string, teamId: string, userId: string) {
    await this.tournaments.owned(tournamentId, userId)
    const team = await this.prisma.team.findFirst({ where: { id: teamId, tournamentId } })
    if (!team) throw new NotFoundException('Team not found')
    return team
  }

  async list(tournamentId: string, teamId: string, userId: string) {
    await this.ownedTeam(tournamentId, teamId, userId)
    return this.owners(teamId)
  }

  private async owners(teamId: string) {
    const rows = await this.prisma.teamOwner.findMany({ where: { teamId }, orderBy: { createdAt: 'asc' }, include: { user: { select: { email: true, name: true, mustChangePassword: true } } } })
    return rows.map((o) => ({ id: o.id, email: o.user.email, name: o.user.name, createdAt: o.createdAt, pendingFirstLogin: o.user.mustChangePassword }))
  }

  /**
   * Give someone owner access. A new email gets an account with a temporary password, returned
   * once for the organiser to pass on. An existing account just gains access — its password is never touched.
   */
  async create(tournamentId: string, teamId: string, userId: string, dto: CreateOwnerDto) {
    const team = await this.ownedTeam(tournamentId, teamId, userId)
    if ((await this.prisma.teamOwner.count({ where: { teamId } })) >= MAX_OWNERS) throw new BadRequestException(`A team can have up to ${MAX_OWNERS} owners`)
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (existing && (await this.prisma.teamOwner.findUnique({ where: { teamId_userId: { teamId, userId: existing.id } } }))) {
      throw new ConflictException(`${dto.email} is already an owner of ${team.name}`)
    }
    let password: string | null = null
    const owner = existing ?? (await this.prisma.user.create({
      data: {
        email: dto.email,
        name: (dto.name?.trim() || team.ownerName || dto.email.split('@')[0]).slice(0, 80),
        passwordHash: await bcrypt.hash((password = tempPassword()), 12),
        mustChangePassword: true,
      },
    }))
    await this.prisma.teamOwner.create({ data: { teamId, userId: owner.id } })
    return { owners: await this.owners(teamId), credentials: password ? { email: owner.email, password } : null, existingAccount: !!existing }
  }

  /** A new temporary password — only while the owner is still on the one the organiser gave them. */
  async resetPassword(tournamentId: string, teamId: string, ownerId: string, userId: string) {
    await this.ownedTeam(tournamentId, teamId, userId)
    const row = await this.prisma.teamOwner.findFirst({ where: { id: ownerId, teamId }, include: { user: true } })
    if (!row) throw new NotFoundException('Owner not found')
    if (!row.user.mustChangePassword) throw new BadRequestException('This owner has already set their own password. They can use “Forgot password” on the login page.')
    const password = tempPassword()
    // Bumping the session version signs out anyone still using the old temporary password.
    await this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } } })
    return { credentials: { email: row.user.email, password } }
  }

  async remove(tournamentId: string, teamId: string, ownerId: string, userId: string) {
    await this.ownedTeam(tournamentId, teamId, userId)
    const r = await this.prisma.teamOwner.deleteMany({ where: { id: ownerId, teamId } })
    if (!r.count) throw new NotFoundException('Owner not found')
    // Their account stays (it may own other teams); the shortlist belongs to the team, so it stays too.
    return this.owners(teamId)
  }

  // ───────────── The owner's own view ─────────────

  private async membership(teamId: string, userId: string) {
    const m = await this.prisma.teamOwner.findUnique({ where: { teamId_userId: { teamId, userId } }, select: { team: { select: { tournamentId: true } } } })
    if (!m) throw new NotFoundException('You don’t have access to this team')
    return m.team.tournamentId
  }

  async myTeams(userId: string) {
    const rows = await this.prisma.teamOwner.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        team: {
          select: {
            ...TEAM_FIELDS,
            _count: { select: { players: true, shortlist: true } },
            tournament: { select: { id: true, name: true, status: true, venue: true, auctionDate: true, logoUrl: true, currency: true, maxSquad: true } },
          },
        },
      },
    })
    return rows.map(({ team: { _count, tournament, ...team } }) => ({ ...team, squadSize: _count.players, shortlisted: _count.shortlist, tournament }))
  }

  async view(teamId: string, userId: string) {
    const tournamentId = await this.membership(teamId, userId)
    const [{ displaySettings, ...tournament }, teams, rows, shortlist] = await Promise.all([
      this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { ...TOURNAMENT_FIELDS, displaySettings: true } }),
      this.prisma.team.findMany({ where: { tournamentId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { ...TEAM_FIELDS, _count: { select: { players: true } } } }),
      this.prisma.player.findMany({ where: { tournamentId, approved: true }, orderBy: { serial: 'asc' }, select: { ...PLAYER_FIELDS, extra: true } }),
      this.shortlistOf(teamId),
    ])
    // Everything the organiser has on each player from their sheet or form — the columns the organiser lists
    // first, in their order — except contact details. Labels and rating scales match the big screen.
    const display = displayOf(displaySettings)
    const headings = new Set<string>()
    for (const p of rows) for (const k of Object.keys((p.extra ?? {}) as object)) if (!HIDDEN_HEADING.test(k)) headings.add(EXTRA_PREFIX + k)
    const fields = [...display.listColumns.filter((k) => headings.has(k)), ...[...headings].filter((k) => !display.listColumns.includes(k))]
    const scales = columnScales(rows, fields)
    return {
      tournament,
      teamId,
      teams: teams.map(({ _count, ...t }) => ({ ...t, squadSize: _count.players, maxBid: maxBidFor(t.purse, _count.players, tournament) })),
      players: rows.map(({ extra, ...p }) => ({ ...p, details: screenDetails({ extra }, fields, scales, display.labels), profileUrl: profileUrl(extra, display.nameLink) })),
      ...shortlist,
    }
  }

  /** The team's shortlist in the order it was built, and the price range planned for each player. */
  private async shortlistOf(teamId: string) {
    const rows = await this.prisma.shortlistEntry.findMany({ where: { teamId }, orderBy: { createdAt: 'asc' }, select: { playerId: true, minPrice: true, maxPrice: true } })
    return {
      shortlist: rows.map((s) => s.playerId),
      ranges: Object.fromEntries(rows.filter((s) => s.minPrice !== null || s.maxPrice !== null).map((s) => [s.playerId, { min: s.minPrice, max: s.maxPrice }])),
    }
  }

  async shortlist(teamId: string, playerId: string, userId: string, on: boolean, range?: ShortlistRangeDto) {
    const tournamentId = await this.membership(teamId, userId)
    if (on) {
      const player = await this.prisma.player.findFirst({ where: { id: playerId, tournamentId, approved: true }, select: { id: true } })
      if (!player) throw new NotFoundException('Player not found')
      // Only the ends sent are changed: starring a player keeps a range set earlier.
      const data = {
        ...(range?.minPrice !== undefined && { minPrice: range.minPrice }),
        ...(range?.maxPrice !== undefined && { maxPrice: range.maxPrice }),
      }
      const cur = await this.prisma.shortlistEntry.findUnique({ where: { teamId_playerId: { teamId, playerId } }, select: { minPrice: true, maxPrice: true } })
      const min = data.minPrice !== undefined ? data.minPrice : cur?.minPrice ?? null
      const max = data.maxPrice !== undefined ? data.maxPrice : cur?.maxPrice ?? null
      if (min !== null && max !== null && min > max) throw new BadRequestException('The lowest price can’t be more than the highest')
      await this.prisma.shortlistEntry.upsert({ where: { teamId_playerId: { teamId, playerId } }, create: { teamId, playerId, ...data }, update: data })
    } else {
      await this.prisma.shortlistEntry.deleteMany({ where: { teamId, playerId } })
    }
    return this.shortlistOf(teamId)
  }
}

/** Organiser side: who can sign in as this team's owner. */
@Controller('tournaments/:id/teams/:teamId/owners')
@UseGuards(JwtAuthGuard)
export class TeamOwnersController {
  constructor(private readonly owners: OwnersService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('teamId') teamId: string) {
    return this.owners.list(id, teamId, u.id)
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('teamId') teamId: string, @Body() dto: CreateOwnerDto) {
    return this.owners.create(id, teamId, u.id, dto)
  }

  @Post(':ownerId/reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  resetPassword(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('teamId') teamId: string, @Param('ownerId') ownerId: string) {
    return this.owners.resetPassword(id, teamId, ownerId, u.id)
  }

  @Delete(':ownerId')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('teamId') teamId: string, @Param('ownerId') ownerId: string) {
    return this.owners.remove(id, teamId, ownerId, u.id)
  }
}

/** A signed-in team owner: their teams, each with the squad, the player list and their shortlist. */
@Controller('owner/teams')
@UseGuards(JwtAuthGuard)
export class OwnerController {
  constructor(private readonly owners: OwnersService) {}

  @Get()
  myTeams(@CurrentUser() u: AuthUser) {
    return this.owners.myTeams(u.id)
  }

  @Get(':teamId')
  view(@CurrentUser() u: AuthUser, @Param('teamId') teamId: string) {
    return this.owners.view(teamId, u.id)
  }

  /** Shortlist a player; the body can also set the price range the team plans to buy them in. */
  @Put(':teamId/shortlist/:playerId')
  add(@CurrentUser() u: AuthUser, @Param('teamId') teamId: string, @Param('playerId') playerId: string, @Body() range: ShortlistRangeDto) {
    return this.owners.shortlist(teamId, playerId, u.id, true, range)
  }

  @Delete(':teamId/shortlist/:playerId')
  removeFromShortlist(@CurrentUser() u: AuthUser, @Param('teamId') teamId: string, @Param('playerId') playerId: string) {
    return this.owners.shortlist(teamId, playerId, u.id, false)
  }
}
