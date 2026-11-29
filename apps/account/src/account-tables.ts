import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const CREATE_ACCOUNTS = `
  CREATE TABLE IF NOT EXISTS accounts (
    id int NOT NULL AUTO_INCREMENT,
    email varchar(255) NOT NULL,
    password varchar(255) NOT NULL,
    role varchar(32) NOT NULL,
    confirmed tinyint NOT NULL DEFAULT 0,
    granted_on varchar(10) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY one_email (email)
  )
`;

const CREATE_ADDRESSES = `
  CREATE TABLE IF NOT EXISTS addresses (
    account_id int NOT NULL,
    street varchar(255) NULL,
    city varchar(255) NULL,
    country varchar(255) NULL,
    PRIMARY KEY (account_id)
  )
`;

export async function ensureAccountTables(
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
    await connection.query(CREATE_ACCOUNTS);
    await connection.query(CREATE_ADDRESSES);
  } finally {
    await connection.end();
  }
}
