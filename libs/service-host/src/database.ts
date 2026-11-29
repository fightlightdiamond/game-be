import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { createConnection } from 'mysql2/promise';

const ALLOWED = new Set<string>([
  'bet_account',
  'bet_catalog',
  'bet_house_betting',
  'bet_ledger',
  'bet_notification',
  'bet_roster',
]);

export type ServiceDatabaseName =
  | 'bet_account'
  | 'bet_catalog'
  | 'bet_house_betting'
  | 'bet_ledger'
  | 'bet_notification'
  | 'bet_roster';

export type ServiceDatabase = {
  host: string;
  name: ServiceDatabaseName;
  password: string;
  port: number;
  username: string;
};

export function serviceDatabase(name: ServiceDatabaseName): ServiceDatabase {
  if (!ALLOWED.has(name)) {
    throw new Error(`Unknown service database ${name}`);
  }
  return {
    host: process.env.MYSQL_HOST ?? '127.0.0.1',
    name,
    password: process.env.MYSQL_PASSWORD ?? 'hero',
    port: Number(process.env.MYSQL_PORT ?? 33068),
    username: process.env.MYSQL_USER ?? 'root',
  };
}

export async function ensureDatabase(database: ServiceDatabase): Promise<void> {
  const connection = await createConnection({
    host: database.host,
    password: database.password,
    port: database.port,
    user: database.username,
  });
  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database.name}\``,
    );
  } catch (error) {
    const errno = (error as { errno?: number }).errno;
    if (errno !== 1044 && errno !== 1227) {
      throw error;
    }
    const existing = await createConnection({
      database: database.name,
      host: database.host,
      password: database.password,
      port: database.port,
      user: database.username,
    });
    await existing.end();
  } finally {
    await connection.end();
  }
}

/** Connects a service to its own database. synchronize stays off. */
export function emptyDatabaseOptions(
  database: ServiceDatabase,
  entities: TypeOrmModuleOptions['entities'] = [],
): TypeOrmModuleOptions {
  return {
    type: 'mysql',
    host: database.host,
    port: database.port,
    username: database.username,
    password: database.password,
    database: database.name,
    entities,
    synchronize: false,
    autoLoadEntities: true,
    logging: false,
  };
}
