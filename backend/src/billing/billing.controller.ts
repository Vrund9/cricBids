import { BadRequestException, Body, Controller, Get, Headers, HttpCode, HttpException, HttpStatus, Injectable, Logger, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common'
import type { RawBodyRequest } from '@nestjs/common'
import { SkipThrottle, Throttle } from '@nestjs/throttler'
import type { Request } from 'express'
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator'
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt.guard'
import { PrismaService } from '../prisma/prisma.service'
import { TournamentsService } from '../tournaments/tournaments.service'
import { RealtimeService } from '../realtime/realtime.service'
import { billingMode, PRICING } from '../common/plans'
import { discounted, rewardDiscount } from '../common/rewards'
import type { PaymentKind } from '../generated/prisma/enums'
import type { Prisma } from '../generated/prisma/client'
import { createRazorpayOrder, razorpayKeys, validCheckoutSignature, validWebhookSignature } from './razorpay'

class CheckoutDto {
  /** Total paid extra teams wanted (on top of the free allowance). Only the increase is charged. */
  @IsOptional() @IsInt() @Min(0) @Max(50) extraTeams?: number
  @IsOptional() @IsBoolean() theme?: boolean
  @IsOptional() @IsBoolean() auctionFee?: boolean
  @IsOptional() @IsBoolean() randomAuction?: boolean
  /** Pro for this auction: replaces every individual add-on */
  @IsOptional() @IsBoolean() pro?: boolean
  /** Spend reward points: whole blocks of 100 points = 10% off each, up to 50% */
  @IsOptional() @IsBoolean() usePoints?: boolean
}

class VerifyDto {
  @IsString() @Matches(/^order_\w+$/) orderId: string
  @IsString() @Matches(/^pay_\w+$/) paymentId: string
  @IsString() @Matches(/^[a-f0-9]{64}$/) signature: string
}

class RedeemDto {
  @IsString() @MinLength(4) @MaxLength(40) code: string
}

interface Line {
  kind: PaymentKind
  quantity: number
  amount: number
  label: string
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  /**
   * Unlock what was bought and record it. Shared by demo checkout (nothing charged) and a paid
   * Razorpay order. `strictPoints`: demo refuses if the points are gone; a paid order already
   * collected the discounted price, so it goes through and spends whatever points remain.
   */
  async grant(
    tx: Prisma.TransactionClient,
    g: { userId: string; tournamentId: string; lines: Line[]; pct: number; pointsUsed: number; source: 'DEMO' | 'GATEWAY'; charged: number; gatewayRef?: string; strictPoints: boolean },
  ) {
    if (g.pointsUsed) {
      const r = await tx.user.updateMany({ where: { id: g.userId, rewardPoints: { gte: g.pointsUsed } }, data: { rewardPoints: { decrement: g.pointsUsed } } })
      if (!r.count && g.strictPoints) throw new BadRequestException('Not enough reward points — refresh and try again')
    }
    // The tournament may have been deleted while the organiser was paying; the payment is still recorded.
    const t = await tx.tournament.findUnique({ where: { id: g.tournamentId }, select: { id: true } })
    if (t) {
      const teams = g.lines.find((l) => l.kind === 'EXTRA_TEAMS')?.quantity
      await tx.tournament.update({
        where: { id: t.id },
        data: {
          extraTeams: teams ? { increment: teams } : undefined,
          themeUnlocked: g.lines.some((l) => l.kind === 'THEME_UNLOCK') ? true : undefined,
          auctionFeePaid: g.lines.some((l) => l.kind === 'AUCTION_FEE') ? true : undefined,
          randomUnlocked: g.lines.some((l) => l.kind === 'RANDOM_AUCTION') ? true : undefined,
          ...(g.lines.some((l) => l.kind === 'TOURNAMENT_PRO') ? { plan: 'PRO' as const, planActivatedAt: new Date() } : {}),
        },
      })
    }
    // Split the amount collected across the lines; rounding is settled on the first line so they add up exactly.
    // Demo mode charges nothing, so the collected amount stays 0; list price and discount are kept for reference.
    const shares = g.lines.map((l) => (g.source === 'GATEWAY' ? discounted(l.amount, g.pct) : 0))
    if (shares.length) shares[0] += g.charged - shares.reduce((a, s) => a + s, 0)
    for (const [i, l] of g.lines.entries()) {
      await tx.payment.create({
        data: {
          userId: g.userId,
          tournamentId: t ? t.id : null,
          kind: l.kind,
          source: g.source,
          amount: shares[i],
          quantity: l.quantity,
          listPrice: l.amount,
          discountPct: g.pct,
          pointsUsed: i === 0 ? g.pointsUsed : 0,
          gatewayRef: g.gatewayRef,
          note: g.pct ? `${l.label} · ${g.pct}% reward discount → ₹${discounted(l.amount, g.pct)}` : l.label,
        },
      })
    }
  }

  /** Grant a paid order exactly once — /verify and the webhook can both arrive, in either order. */
  async fulfil(gatewayOrderId: string, gatewayPaymentId: string) {
    const order = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.paymentOrder.updateMany({ where: { gatewayOrderId, status: 'CREATED' }, data: { status: 'PAID', gatewayPaymentId, paidAt: new Date() } })
      if (!claimed.count) return null
      const o = await tx.paymentOrder.findUniqueOrThrow({ where: { gatewayOrderId } })
      await this.grant(tx, { userId: o.userId, tournamentId: o.tournamentId, lines: o.lines as unknown as Line[], pct: o.discountPct, pointsUsed: o.pointsUsed, source: 'GATEWAY', charged: o.amount, gatewayRef: gatewayPaymentId, strictPoints: false })
      return o
    })
    if (order) this.realtime.stateChanged(order.tournamentId)
  }
}

/**
 * Pay-per-use purchases for a tournament.
 *  - BILLING_MODE=demo (default outside production): purchases activate instantly without charging.
 *  - BILLING_MODE=razorpay: checkout creates a Razorpay order; add-ons unlock only after the payment is
 *    verified — by the Checkout signature (/billing/razorpay/verify) or the webhook, whichever comes first.
 */
@Controller('billing')
@UseGuards(JwtAuthGuard)
export class BillingController {
  private readonly log = new Logger('Billing')

  constructor(
    private readonly prisma: PrismaService,
    private readonly tournaments: TournamentsService,
    private readonly realtime: RealtimeService,
    private readonly billing: BillingService,
  ) {}

  private charge(): 'demo' | 'razorpay' {
    const mode = billingMode()
    if (mode === 'demo') return mode
    if (mode === 'razorpay' && razorpayKeys()) return mode
    throw new HttpException('Online payments are not configured yet. Contact support to upgrade.', HttpStatus.PAYMENT_REQUIRED)
  }

  /** What the requested add-ons cost, given what the tournament already owns. */
  private async lines(id: string, dto: CheckoutDto) {
    const info = await this.tournaments.plan(id)
    if (dto.pro) return { info, lines: [{ kind: 'TOURNAMENT_PRO' as PaymentKind, quantity: 1, amount: PRICING.pro, label: 'Pro for this auction' }], wantTeams: info.purchases.extraTeams }
    const lines: Line[] = []
    const room = info.limits.teamCap - info.limits.includedTeams
    const wantTeams = Math.min(room, dto.extraTeams ?? info.purchases.extraTeams)
    const newTeams = Math.max(0, wantTeams - info.purchases.extraTeams)
    if (newTeams) lines.push({ kind: 'EXTRA_TEAMS', quantity: newTeams, amount: newTeams * PRICING.perExtraTeam, label: `${newTeams} extra team${newTeams === 1 ? '' : 's'}` })
    if (dto.theme && !info.limits.customTheme) lines.push({ kind: 'THEME_UNLOCK', quantity: 1, amount: PRICING.themeUnlock, label: 'Theme customisation' })
    if (dto.randomAuction && !info.limits.randomAuction) lines.push({ kind: 'RANDOM_AUCTION', quantity: 1, amount: PRICING.randomAuction, label: 'Random auction' })
    if (dto.auctionFee && info.limits.auctionFeeDue) lines.push({ kind: 'AUCTION_FEE', quantity: 1, amount: PRICING.auctionFee, label: `Auction fee (auction #${info.sequence})` })
    return { info, lines, wantTeams }
  }

  @Post('tournaments/:id/checkout')
  @HttpCode(200)
  async checkout(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: CheckoutDto) {
    const t = await this.tournaments.owned(id, u.id)
    if (t.status === 'COMPLETED') throw new BadRequestException('This auction is complete')
    const { info, lines } = await this.lines(id, dto)
    if (info.plan === 'PRO') throw new BadRequestException('This auction already has everything unlocked')
    if (!lines.length) throw new BadRequestException('Nothing to buy — those add-ons are already active')
    const mode = this.charge()

    const subtotal = lines.reduce((a, l) => a + l.amount, 0)
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { rewardPoints: true, name: true, email: true } })
    const { pct, pointsUsed } = dto.usePoints ? rewardDiscount(user.rewardPoints) : { pct: 0, pointsUsed: 0 }
    const total = discounted(subtotal, pct)

    if (mode === 'razorpay') {
      // Nothing unlocks yet: the browser opens Razorpay Checkout, and /verify or the webhook grants it once paid.
      const order = await createRazorpayOrder(total, `bw_${id}_${Date.now().toString(36)}`, { tournamentId: id, userId: u.id }).catch((e: Error) => {
        this.log.error(e.message)
        throw new HttpException('Couldn’t start the payment. Please try again in a moment.', HttpStatus.BAD_GATEWAY)
      })
      await this.prisma.paymentOrder.create({
        data: { userId: u.id, tournamentId: id, gatewayOrderId: order.id, amount: total, discountPct: pct, pointsUsed, lines: lines as unknown as Prisma.InputJsonValue },
      })
      return {
        checkout: {
          keyId: razorpayKeys()!.keyId,
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          description: pct ? `${lines.map((l) => l.label).join(', ')} · ${pct}% off` : lines.map((l) => l.label).join(', '),
          prefill: { name: user.name, email: user.email },
        },
      }
    }

    await this.prisma.$transaction((tx) => this.billing.grant(tx, { userId: u.id, tournamentId: id, lines, pct, pointsUsed, source: 'DEMO', charged: 0, strictPoints: true }))
    this.realtime.stateChanged(id)
    return this.receipt(u.id, id, lines, subtotal, pct, pointsUsed)
  }

  private async receipt(userId: string, tournamentId: string, lines: Line[], subtotal: number, pct: number, pointsUsed: number) {
    const after = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { rewardPoints: true } })
    return {
      plan: await this.tournaments.plan(tournamentId),
      receipt: { lines, subtotal, discountPct: pct, pointsUsed, total: discounted(subtotal, pct), rewardPoints: after.rewardPoints },
    }
  }

  /** Called by the browser when Razorpay Checkout reports success. The signature proves Razorpay issued it. */
  @Post('razorpay/verify')
  @HttpCode(200)
  async verify(@CurrentUser() u: AuthUser, @Body() dto: VerifyDto) {
    const order = await this.prisma.paymentOrder.findUnique({ where: { gatewayOrderId: dto.orderId } })
    if (!order || order.userId !== u.id) throw new NotFoundException('Payment not found')
    if (!validCheckoutSignature(dto.orderId, dto.paymentId, dto.signature)) throw new BadRequestException('Payment could not be verified')
    await this.billing.fulfil(dto.orderId, dto.paymentId)
    const lines = order.lines as unknown as Line[]
    return this.receipt(u.id, order.tournamentId, lines, lines.reduce((a, l) => a + l.amount, 0), order.discountPct, order.pointsUsed)
  }

  /** A one-time code from the BidWicket team: unlocks everything on this account until revoked. */
  @Post('redeem-code')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 8 } })
  async redeem(@CurrentUser() u: AuthUser, @Body() dto: RedeemDto) {
    const code = await this.prisma.planCode.findUnique({ where: { code: dto.code.trim().toUpperCase() } })
    if (!code || code.revokedAt) throw new NotFoundException('That code isn’t valid')
    if (code.redeemedById && code.redeemedById !== u.id) throw new BadRequestException('That code has already been used by another account')
    const already = await this.prisma.planCode.findUnique({ where: { redeemedById: u.id } })
    if (already && already.id !== code.id && !already.revokedAt) throw new BadRequestException('Your account already has full access from a plan code')
    await this.prisma.$transaction(async (tx) => {
      // A revoked code previously on this account is detached so the unique link can move.
      if (already && already.id !== code.id) await tx.planCode.update({ where: { id: already.id }, data: { redeemedById: null } })
      await tx.planCode.update({ where: { id: code.id }, data: { redeemedById: u.id, redeemedAt: code.redeemedAt ?? new Date() } })
      await tx.user.update({ where: { id: u.id }, data: { fullAccess: true } })
    })
    return { fullAccess: true }
  }

  @Get('me')
  async me(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { rewardPoints: true, fullAccess: true, auctionsCreated: true, planCode: { select: { code: true, redeemedAt: true } } } })
    return { ...user, pricing: PRICING }
  }
}

interface RazorpayWebhook {
  event: string
  payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; status: string } } }
}

/**
 * Razorpay → us, with no user session. Covers organisers who close the tab right after paying.
 * Set it up in Razorpay Dashboard → Webhooks: URL <API>/billing/razorpay/webhook, events
 * payment.captured + order.paid, secret = RAZORPAY_WEBHOOK_SECRET.
 */
@Controller('billing/razorpay')
@SkipThrottle()
export class RazorpayWebhookController {
  private readonly log = new Logger('RazorpayWebhook')

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-razorpay-signature') signature?: string) {
    if (!req.rawBody || !signature || !validWebhookSignature(req.rawBody, signature)) throw new BadRequestException('Invalid signature')
    const body = req.body as RazorpayWebhook
    const payment = body.payload?.payment?.entity
    // Acknowledge everything else so Razorpay doesn't retry events we don't act on.
    if ((body.event !== 'payment.captured' && body.event !== 'order.paid') || !payment?.order_id) return { ok: true }
    const order = await this.prisma.paymentOrder.findUnique({ where: { gatewayOrderId: payment.order_id } })
    if (!order) return { ok: true }
    if (payment.amount !== order.amount * 100) {
      this.log.error(`Amount mismatch on ${payment.order_id}: paid ${payment.amount} paise, expected ${order.amount * 100}`)
      return { ok: true }
    }
    await this.billing.fulfil(payment.order_id, payment.id)
    return { ok: true }
  }
}
