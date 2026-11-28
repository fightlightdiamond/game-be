import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { LoginGrantLedger } from './login-grant-ledger';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  providers: [LoginGrantLedger],
})
export class AppModule {}
