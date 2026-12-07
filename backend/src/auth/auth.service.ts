import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import bcrypt from 'bcryptjs'
import { OAuth2Client } from 'google-auth-library'
import { PrismaService } from '../prisma/prisma.service'
import { MailService } from '../mail/mail.service'
import { randomToken, sha256 } from '../common/util'
import { isAdminUser } from '../common/admin'
import { settings } from '../common/settings'
import { ChangePasswordDto, GoogleLoginDto, LoginDto, ResetPasswordDto, SignupDto, UpdateProfileDto } from './auth.dto'
import type { User } from '../generated/prisma/client'
import { loginGuard } from './login-guard'

const RESET_TTL_MS = 60 * 60 * 1000

interface GoogleProfile {
  sub: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}
// Compared against when the email doesn't exist so timing is identical.
const DUMMY_HASH = bcrypt.hashSync('cricbid-timing-guard', 12)

@Injectable()
export class AuthService {
  private readonly google = new OAuth2Client()

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  private publicUser(u: User) {
    return {
      id: u.id, name: u.name, email: u.email, avatarUrl: u.avatarUrl, createdAt: u.createdAt, seasonPassUntil: u.seasonPassUntil,
      hasPassword: !!u.passwordHash,
      rewardPoints: u.rewardPoints,
      fullAccess: u.fullAccess,
      isAdmin: isAdminUser(u),
      toursSeen: u.toursSeen,
      posterPrices: u.posterPrices,
      auctionsCreated: u.auctionsCreated,
      mustChangePassword: u.mustChangePassword,
    }
  }

  /** The user as the web app sees it, plus how many teams they own (owner-only accounts get the owner area). */
  private async view(u: User) {
    const ownerTeams = await this.prisma.teamOwner.count({ where: { userId: u.id } })
    return { ...this.publicUser(u), ownerTeams }
  }

  private async session(u: User) {
    if (u.suspendedAt) throw new ForbiddenException('This account has been suspended. Contact support if you think this is a mistake.')
    // One active session per account: the new version invalidates every token issued before it.
    const user = await this.prisma.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date(), sessionVersion: { increment: 1 } } })
    const token = await this.jwt.signAsync({ sub: user.id, email: user.email, sv: user.sessionVersion })
    return { token, user: await this.view(user) }
  }

  private assertSignupsOpen() {
    if (!settings().signupsEnabled) throw new ForbiddenException('New sign-ups are paused right now. Please try again later.')
  }

  async signup(dto: SignupDto) {
    this.assertSignupsOpen()
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (existing) throw new ConflictException('An account with this email already exists')
    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email: dto.email, passwordHash: await bcrypt.hash(dto.password, 12) },
    })
    return this.session(user)
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } })
    // Always run bcrypt so response time doesn't reveal whether the email exists.
    loginGuard.check(dto.email)
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH)
    if (!user || !ok) {
      loginGuard.fail(dto.email)
      throw new UnauthorizedException('Incorrect email or password')
    }
    loginGuard.reset(dto.email)
    return this.session(user)
  }

  /** Resolves a verified Google profile from an ID token or an access token issued to our client ID. */
  private async googleProfile(dto: GoogleLoginDto, clientId: string): Promise<GoogleProfile | undefined> {
    if (dto.credential) {
      return (await this.google.verifyIdToken({ idToken: dto.credential, audience: clientId })).getPayload()
    }
    // Access tokens: first make sure the token was issued to *our* client, otherwise any app's token would work.
    const info = await this.google.getTokenInfo(dto.accessToken!)
    if (info.aud !== clientId && info.azp !== clientId) return undefined
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${dto.accessToken}` } })
    if (!res.ok) return undefined
    const profile = (await res.json()) as GoogleProfile
    return profile.sub === info.sub ? profile : undefined
  }

  /** Sign in (or sign up) with Google. */
  async googleLogin(dto: GoogleLoginDto) {
    const clientId = process.env.GOOGLE_CLIENT_ID
    if (!clientId) throw new ServiceUnavailableException('Google sign-in is not configured')
    let payload: GoogleProfile | undefined
    try {
      payload = await this.googleProfile(dto, clientId)
    } catch {
      throw new UnauthorizedException('Google sign-in failed. Please try again.')
    }
    if (!payload) throw new UnauthorizedException('Google sign-in failed. Please try again.')
    if (!payload.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException('Your Google account email is not verified')
    }
    const email = payload.email.toLowerCase()

    let user = await this.prisma.user.findUnique({ where: { googleId: payload.sub } })
    if (!user) {
      const existing = await this.prisma.user.findUnique({ where: { email } })
      if (!existing) this.assertSignupsOpen()
      // Google has verified the address, so link it to an existing password account with the same email.
      user = existing
        ? await this.prisma.user.update({
            where: { id: existing.id },
            data: { googleId: payload.sub, avatarUrl: existing.avatarUrl ?? payload.picture },
          })
        : await this.prisma.user.create({
            data: { email, googleId: payload.sub, name: (payload.name || email.split('@')[0]).slice(0, 80), avatarUrl: payload.picture },
          })
    }
    return this.session(user)
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User not found')
    return this.view(user)
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({ where: { id: userId }, data: { name: dto.name?.trim(), avatarUrl: dto.avatarUrl, posterPrices: dto.posterPrices } })
    return this.view(user)
  }

  async markTourSeen(userId: string, tour: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { toursSeen: true } })
    if (!u) throw new NotFoundException('User not found')
    if (u.toursSeen.includes(tour)) return this.me(userId)
    const user = await this.prisma.user.update({ where: { id: userId }, data: { toursSeen: { push: tour } } })
    return this.view(user)
  }

  /** "Take the tour" in the account menu: every tour plays again. */
  async resetTours(userId: string) {
    const user = await this.prisma.user.update({ where: { id: userId }, data: { toursSeen: [] } })
    return this.view(user)
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User not found')
    // Google-only accounts have no password yet, and owners on an organiser's temporary password
    // have just signed in with it: both may set one without the current password.
    if (user.passwordHash && !user.mustChangePassword && !(await bcrypt.compare(dto.currentPassword ?? '', user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect')
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 12), mustChangePassword: false } })
    return { ok: true }
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } })
    if (user) {
      const token = randomToken(32)
      await this.prisma.user.update({
        where: { id: user.id },
        data: { resetTokenHash: sha256(token), resetTokenExp: new Date(Date.now() + RESET_TTL_MS) },
      })
      const origin = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0].trim()
      const link = `${origin}/reset-password?token=${token}`
      await this.mail.send(
        user.email,
        'Reset your BidWicket password',
        `<p>Hi ${user.name},</p><p><a href="${link}">Click here to reset your password</a>. The link is valid for 1 hour.</p>`,
        `Hi ${user.name},\nReset your password: ${link}\nThe link is valid for 1 hour.`,
      )
    }
    // Same response either way so emails can't be enumerated.
    return { ok: true }
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: { resetTokenHash: sha256(dto.token), resetTokenExp: { gt: new Date() } },
    })
    if (!user) throw new BadRequestException('This reset link is invalid or has expired')
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.password, 12), resetTokenHash: null, resetTokenExp: null, mustChangePassword: false },
    })
    return this.session(user)
  }
}
