import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { AccountStore } from './account-store';
import { AccountController } from './account.controller';
import { Accounts } from './accounts';
import { database, serviceName } from './database';
import { LedgerClient } from './ledger-client';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [AccountController],
  providers: [AccountStore, LedgerClient, Accounts],
})
export class AppModule {}
