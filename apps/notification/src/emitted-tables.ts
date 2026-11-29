import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const CREATE_INBOX = `
  CREATE TABLE IF NOT EXISTS inbox (
    outbox_id int NOT NULL,
    effect_key varchar(255) NOT NULL,
    disposition varchar(16) NOT NULL,
    PRIMARY KEY (outbox_id, effect_key)
  )
`;

const CREATE_EMITTED = `
  CREATE TABLE IF NOT EXISTS emitted (
    kind varchar(32) NOT NULL,
    match_id int NOT NULL,
    PRIMARY KEY (kind, match_id)
  )
`;

export async function ensureEmittedTables(
  database: ServiceDatabase,
): Promise<void> {
  const connection = await createConnection({
    host: database.host,
    password: database.password,
    port: database.port,
    user: database.username,
    database: database.name,
  });
  try {
    await connection.query(CREATE_EMITTED);
    await connection.query(CREATE_INBOX);
  } finally {
    await connection.end();
  }
}
