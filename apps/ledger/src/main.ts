import 'dotenv/config';

import { NestFactory } from '@nestjs/core';

import { ensureDatabase } from '@bet-herox/service-host';

import { AppModule } from './app.module';
import { database, port, serviceName } from './database';
import { LedgerAccounts } from './ledger-accounts';
import { ensureLedgerTables } from './ledger-tables';

async function bootstrap(): Promise<void> {
  await ensureDatabase(database);
  await ensureLedgerTables(database);
  const app = await NestFactory.create(AppModule);
  await app.get(LedgerAccounts).seedFromMonolith();
  await app.listen(port);
  console.log(`${serviceName} listening on ${port}`);
}

void bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
