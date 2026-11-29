import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { ServiceHostModule } from '@bet-herox/service-host';

import { CatalogClient } from './catalog-client';
import { database, serviceName } from './database';
import { HouseMatches } from './house-matches';
import { HouseController } from './house.controller';
import { LedgerClient } from './ledger-client';
import { MatchClock, MatchDelayConsumer } from './match-clock';
import { MatchStore } from './match-store';
import { NotificationClient } from './notification-client';
import { OutboxPublisher } from './outbox-publisher';
import { RosterClient } from './roster-client';

@Module({
  imports: [
    ServiceHostModule.forRoot(serviceName, database),
    ScheduleModule.forRoot(),
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST ?? '127.0.0.1',
        port: Number(process.env.REDIS_PORT ?? 63791),
        db: Number(process.env.REDIS_DB ?? 0),
        ...(process.env.REDIS_PASSWORD
          ? { password: process.env.REDIS_PASSWORD }
          : {}),
      },
    }),
    BullModule.registerQueue({ name: 'bet' }),
  ],
  controllers: [HouseController],
  providers: [
    MatchStore,
    CatalogClient,
    LedgerClient,
    HouseMatches,
    MatchClock,
    MatchDelayConsumer,
    OutboxPublisher,
    RosterClient,
    NotificationClient,
  ],
})
export class AppModule {}
