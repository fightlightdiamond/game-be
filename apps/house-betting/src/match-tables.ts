import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS match_events (
    match_id int NOT NULL,
    version int NOT NULL,
    type varchar(32) NOT NULL,
    payload json NOT NULL,
    PRIMARY KEY (match_id, version)
  )`,
  `CREATE TABLE IF NOT EXISTS match_snapshots (
    match_id int NOT NULL,
    version int NOT NULL,
    phase varchar(16) NOT NULL,
    payload json NOT NULL,
    PRIMARY KEY (match_id)
  )`,
  `CREATE TABLE IF NOT EXISTS match_seq (
    id int NOT NULL AUTO_INCREMENT,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS public_outbox (
    id int NOT NULL AUTO_INCREMENT,
    match_id int NOT NULL,
    kind varchar(32) NOT NULL,
    payload json NOT NULL,
    published_at datetime NULL,
    attempts int NOT NULL DEFAULT 0,
    next_attempt_at datetime(3) NULL,
    disposition varchar(16) NOT NULL DEFAULT 'pending',
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS clock_lease (
    id tinyint NOT NULL,
    token int NOT NULL,
    holder varchar(64) NOT NULL,
    until_ms bigint NOT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS stake_sagas (
    id int NOT NULL AUTO_INCREMENT,
    match_id int NOT NULL,
    account_id int NOT NULL,
    hero_id int NOT NULL,
    amount int NOT NULL,
    state varchar(16) NOT NULL,
    active_key varchar(64) GENERATED ALWAYS AS (
      CASE
        WHEN state = 'Compensated' THEN NULL
        ELSE CONCAT(match_id, ':', account_id)
      END
    ) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY one_open_stake (active_key)
  )`,
];

const ADDED_COLUMNS = [
  'ALTER TABLE match_snapshots ADD COLUMN fencing_token int NOT NULL DEFAULT 0',
];

const OUTBOX_COLUMNS = [
  'ALTER TABLE public_outbox ADD COLUMN attempts int NOT NULL DEFAULT 0',
  'ALTER TABLE public_outbox ADD COLUMN next_attempt_at datetime(3) NULL',
  "ALTER TABLE public_outbox ADD COLUMN disposition varchar(16) NOT NULL DEFAULT 'pending'",
  'ALTER TABLE public_outbox ADD COLUMN trace_id varchar(64) NULL',
  'ALTER TABLE stake_sagas ADD COLUMN trace_id varchar(64) NULL',
];

function isDuplicateColumn(error: unknown): boolean {
  const candidate = error as { code?: string; errno?: number };
  return candidate.code === 'ER_DUP_FIELDNAME' || candidate.errno === 1060;
}

export async function ensureMatchTables(
  database: ServiceDatabase,
): Promise<void> {
  const connection = await createConnection({
    database: database.name,
    host: database.host,
    password: database.password,
    port: database.port,
    user: database.username,
  });
  try {
    for (const statement of STATEMENTS) {
      await connection.query(statement);
    }
    await connection.query(
      `INSERT INTO clock_lease (id, token, holder, until_ms)
       VALUES (1, 0, '', 0)
       ON DUPLICATE KEY UPDATE id = id`,
    );
    for (const statement of [...ADDED_COLUMNS, ...OUTBOX_COLUMNS]) {
      try {
        await connection.query(statement);
      } catch (error) {
        if (!isDuplicateColumn(error)) {
          throw error;
        }
      }
    }
  } finally {
    await connection.end();
  }
}
