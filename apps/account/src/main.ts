import 'dotenv/config';

import { NestFactory } from '@nestjs/core';

import { ensureDatabase } from '@bet-herox/service-host';

import { ensureAccountTables } from './account-tables';
import { Accounts } from './accounts';
import { AppModule } from './app.module';
import { database, port, serviceName } from './database';

async function bootstrap(): Promise<void> {
  await ensureDatabase(database);
  await ensureAccountTables(database);
  const app = await NestFactory.create(AppModule);
  await app.get(Accounts).seedFromMonolith();
  await app.listen(port);
  console.log(`${serviceName} listening on ${port}`);
}

void bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
