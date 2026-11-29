import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { InternalGuard, ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { LedgerAccounts } from './ledger-accounts';
import { LedgerController } from './ledger.controller';
import { RewardsConsumer } from './rewards-consumer';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [LedgerController],
  providers: [LedgerAccounts, RewardsConsumer],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(InternalGuard).forRoutes('*');
  }
}
