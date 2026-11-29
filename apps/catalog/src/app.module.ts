import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { InternalGuard, ServiceHostModule } from '@bet-herox/service-host';

import { database, serviceName } from './database';
import { HeroReadController } from './hero-read.controller';
import { HeroOrmEntity } from './hero.orm-entity';
import { HeroRepository } from './hero.repository';
import { PublishedHeroController } from './published-hero.controller';

@Module({
  imports: [
    ServiceHostModule.forRoot(serviceName, database, [HeroOrmEntity]),
    TypeOrmModule.forFeature([HeroOrmEntity]),
  ],
  controllers: [PublishedHeroController, HeroReadController],
  providers: [HeroRepository],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(InternalGuard).forRoutes('*');
  }
}
