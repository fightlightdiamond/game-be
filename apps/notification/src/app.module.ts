import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { InternalGuard, ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { EmittedStore } from './emitted-store';
import { EventsController } from './events.controller';
import { GameGateway } from './game.gateway';
import { KafkaInbox } from './kafka-inbox';
import { PublicEventConsumer } from './public-event.consumer';
import { SocketsController } from './sockets.controller';

@Module({
  imports: [ServiceHostModule.forRoot(serviceName, database)],
  controllers: [SocketsController, EventsController],
  providers: [EmittedStore, GameGateway, PublicEventConsumer, KafkaInbox],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(InternalGuard).forRoutes('*');
  }
}
