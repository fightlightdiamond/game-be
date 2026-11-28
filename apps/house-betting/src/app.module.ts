import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { PublicOutbox } from './public-outbox';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  providers: [PublicOutbox],
})
export class AppModule {}
