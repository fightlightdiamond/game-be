import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { LedgerCommands } from './ledger-commands';
import { RewardsPaidConsumer } from './rewards-paid.consumer';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  providers: [LedgerCommands, RewardsPaidConsumer],
})
export class AppModule {}
