import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { LedgerAccounts } from './ledger-accounts';
import { LedgerController } from './ledger.controller';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [LedgerController],
  providers: [LedgerAccounts],
})
export class AppModule {}
