import { Module } from '@nestjs/common';

import { ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { PublicEventConsumer } from './public-event.consumer';
import { SocketsController } from './sockets.controller';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [SocketsController],
  providers: [PublicEventConsumer],
})
export class AppModule {}
