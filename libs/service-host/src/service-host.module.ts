import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';

import { emptyDatabaseOptions, ServiceDatabase } from './database';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { SERVICE_NAME } from './service-name';

@Module({})
export class ServiceHostModule {
  static forRoot(
    serviceName: string,
    database: ServiceDatabase,
    entities: TypeOrmModuleOptions['entities'] = [],
  ): DynamicModule {
    return {
      module: ServiceHostModule,
      imports: [
        TypeOrmModule.forRoot(emptyDatabaseOptions(database, entities)),
      ],
      controllers: [HealthController, MetricsController],
      providers: [{ provide: SERVICE_NAME, useValue: serviceName }],
    };
  }
}
