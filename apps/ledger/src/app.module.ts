import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { LedgerController } from './ledger.controller';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [LedgerController],
})
export class AppModule {}
