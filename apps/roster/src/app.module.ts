import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { CatalogClient } from './catalog-client';
import { database, serviceName } from './database';
import { LedgerClient } from './ledger-client';
import { RewardsConsumer } from './rewards-consumer';
import { RosterStore } from './roster-store';
import { RosterController } from './roster.controller';
import { RosterService } from './roster.service';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [RosterController],
  providers: [
    RosterStore,
    CatalogClient,
    LedgerClient,
    RosterService,
    RewardsConsumer,
  ],
})
export class AppModule {}
