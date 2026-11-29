import 'dotenv/config';

import { NestFactory } from '@nestjs/core';

import { ensureDatabase } from '@bet-herox/service-host';

import { AppModule } from './app.module';
import { database, port, serviceName } from './database';
import { ensureHeroesTable } from './heroes-table';

async function bootstrap(): Promise<void> {
  await ensureDatabase(database);
  await ensureHeroesTable(database);
  const app = await NestFactory.create(AppModule);
  await app.listen(port);
  console.log(`${serviceName} listening on ${port}`);
}

void bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
