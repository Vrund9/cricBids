import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, NotFoundException, Param, Post, Put, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { Transform } from 'class-transformer'
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { randomInt } from 'crypto'
import bcrypt from 'bcryptjs'
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt.guard'
import { PrismaService } from '../prisma/prisma.service'
import { TournamentsService } from '../tournaments/tournaments.service'
import { maxBidFor } from '../common/auction-rules'

class CreateOwnerDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string

  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string
}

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
    const [tournament, teams, players, shortlist] = await Promise.all([
      this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: TOURNAMENT_FIELDS }),
      this.prisma.team.findMany({ where: { tournamentId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { ...TEAM_FIELDS, _count: { select: { players: true } } } }),
      this.prisma.player.findMany({ where: { tournamentId, approved: true }, orderBy: { serial: 'asc' }, select: PLAYER_FIELDS }),
      this.prisma.shortlistEntry.findMany({ where: { teamId }, orderBy: { createdAt: 'asc' }, select: { playerId: true } }),
    ])
    return {
      tournament,
      teamId,
      teams: teams.map(({ _count, ...t }) => ({ ...t, squadSize: _count.players, maxBid: maxBidFor(t.purse, _count.players, tournament) })),
      players,
      shortlist: shortlist.map((s) => s.playerId),
    }
  }

  async shortlist(teamId: string, playerId: string, userId: string, on: boolean) {
    const tournamentId = await this.membership(teamId, userId)
    if (on) {
      const player = await this.prisma.player.findFirst({ where: { id: playerId, tournamentId, approved: true }, select: { id: true } })
      if (!player) throw new NotFoundException('Player not found')
      await this.prisma.shortlistEntry.upsert({ where: { teamId_playerId: { teamId, playerId } }, create: { teamId, playerId }, update: {} })
    } else {
      await this.prisma.shortlistEntry.deleteMany({ where: { teamId, playerId } })
    }
    const rows = await this.prisma.shortlistEntry.findMany({ where: { teamId }, orderBy: { createdAt: 'asc' }, select: { playerId: true } })
    return { shortlist: rows.map((s) => s.playerId) }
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

  @Put(':teamId/shortlist/:playerId')
  add(@CurrentUser() u: AuthUser, @Param('teamId') teamId: string, @Param('playerId') playerId: string) {
    return this.owners.shortlist(teamId, playerId, u.id, true)
  }

  @Delete(':teamId/shortlist/:playerId')
  removeFromShortlist(@CurrentUser() u: AuthUser, @Param('teamId') teamId: string, @Param('playerId') playerId: string) {
    return this.owners.shortlist(teamId, playerId, u.id, false)
  }
}
