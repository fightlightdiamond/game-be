import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const CREATE_EVENTS = `
  CREATE TABLE IF NOT EXISTS ledger_events (
    account_id int NOT NULL,
    version int NOT NULL,
    type varchar(32) NOT NULL,
    amount int NOT NULL,
    idempotency_key varchar(255) NOT NULL,
    PRIMARY KEY (account_id, version),
    UNIQUE KEY one_key_per_account (account_id, idempotency_key)
  )
`;

const CREATE_INBOX = `
  CREATE TABLE IF NOT EXISTS inbox (
    outbox_id int NOT NULL,
    effect_key varchar(255) NOT NULL,
    disposition varchar(16) NOT NULL,
    PRIMARY KEY (outbox_id, effect_key)
  )
`;

const CREATE_TRACES = `
  CREATE TABLE IF NOT EXISTS ledger_traces (
    id int NOT NULL AUTO_INCREMENT,
    trace_id varchar(64) NOT NULL,
    account_id int NOT NULL,
    idempotency_key varchar(255) NOT NULL,
    outcome varchar(16) NOT NULL,
    PRIMARY KEY (id),
    KEY trace_id (trace_id)
  )
`;
const CREATE_SNAPSHOTS = `
  CREATE TABLE IF NOT EXISTS ledger_snapshots (
    account_id int NOT NULL,
    amount int NOT NULL,
    version int NOT NULL,
    PRIMARY KEY (account_id)
  )
`;

export async function ensureLedgerTables(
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
    await connection.query(CREATE_EVENTS);
    await connection.query(CREATE_SNAPSHOTS);
    await connection.query(CREATE_INBOX);
    await connection.query(CREATE_TRACES);
  } finally {
    await connection.end();
  }
}
