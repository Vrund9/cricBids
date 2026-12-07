import { Controller, Get, Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ServeStaticModule } from '@nestjs/serve-static'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { PrismaModule, PrismaService } from './prisma/prisma.service'
import { MailModule } from './mail/mail.service'
import { RealtimeModule } from './realtime/realtime.service'
import { AuthModule } from './auth/auth.module'
import { TournamentsController } from './tournaments/tournaments.controller'
import { TournamentsService } from './tournaments/tournaments.service'
import { TeamsService } from './tournaments/teams.service'
import { PlayersService } from './tournaments/players.service'
import { AuctionController } from './auction/auction.controller'
import { AuctionService } from './auction/auction.service'
import { SnapshotService } from './auction/snapshot.service'
import { AuctionGateway } from './auction/auction.gateway'
import { PublicController } from './public/public.controller'
import { UPLOAD_DIR, UploadsController } from './uploads/uploads'
import { BillingController } from './billing/billing.controller'
import { AdminController, ConfigController } from './admin/admin.controller'
import { AdminService } from './admin/admin.service'
import { AdminFeedbackController, FeedbackController, FeedbackService } from './feedback/feedback'
import { AdminPlanCodesController } from './admin/plan-codes'
import { OwnerController, OwnersService, TeamOwnersController } from './owners/owners'

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`
    return { ok: true, time: new Date().toISOString() }
  }

  /** Keep-awake ping: answers without touching the database, so Neon can still suspend when idle. */
  @Get('live')
  live() {
    return { ok: true }
  }
}

@Module({
  imports: [
    // THROTTLE_DISABLED=true is for load-test staging only: load generators share a few IPs and would just measure 429s.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 300 }], skipIf: () => process.env.THROTTLE_DISABLED === 'true' }),
    ServeStaticModule.forRoot({ rootPath: UPLOAD_DIR, serveRoot: '/uploads', serveStaticOptions: { maxAge: '30d', index: false } }),
    PrismaModule,
    MailModule,
    RealtimeModule,
    AuthModule,
  ],
  controllers: [HealthController, TournamentsController, AuctionController, PublicController, UploadsController, BillingController, AdminController, ConfigController, FeedbackController, AdminFeedbackController, AdminPlanCodesController, TeamOwnersController, OwnerController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    TournamentsService,
    TeamsService,
    PlayersService,
    AuctionService,
    SnapshotService,
    AuctionGateway,
    AdminService,
    FeedbackService,
    OwnersService,
  ],
})
export class AppModule {}
