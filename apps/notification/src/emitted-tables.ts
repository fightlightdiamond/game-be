import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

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
  } finally {
    await connection.end();
  }
}
