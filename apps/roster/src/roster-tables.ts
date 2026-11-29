import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS owned_heroes (
    id int NOT NULL AUTO_INCREMENT,
    account_id int NOT NULL,
    hero_id int NOT NULL,
    level int NOT NULL,
    atk_point int NOT NULL,
    def_point int NOT NULL,
    hp_point int NOT NULL,
    spd_point int NOT NULL,
    crit_rate_point int NOT NULL,
    elo double NOT NULL,
    atk double NOT NULL,
    def double NOT NULL,
    hp double NOT NULL,
    spd double NOT NULL,
    crit_rate double NOT NULL,
    version int NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY one_hero_per_account (account_id)
  )`,
  `CREATE TABLE IF NOT EXISTS elo_matches (
    id int NOT NULL AUTO_INCREMENT,
    hero_info json NOT NULL,
    turns json NOT NULL,
    start_time varchar(32) NOT NULL,
    turn_number int NOT NULL,
    status int NOT NULL,
    winner int NOT NULL,
    loser int NOT NULL,
    type int NOT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS gems (
    id int NOT NULL AUTO_INCREMENT,
    account_id int NOT NULL,
    type varchar(32) NOT NULL,
    level int NOT NULL,
    available_num int NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY one_stack (account_id, type, level)
  )`,
  `CREATE TABLE IF NOT EXISTS level_up_sagas (
    id int NOT NULL AUTO_INCREMENT,
    owned_hero_id int NOT NULL,
    current_level int NOT NULL,
    account_id int NOT NULL,
    fee int NOT NULL,
    state varchar(16) NOT NULL,
    active_key varchar(64) GENERATED ALWAYS AS (
      CASE
        WHEN state = 'Compensated' THEN NULL
        ELSE CONCAT(owned_hero_id, ':', current_level)
      END
    ) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY one_open_level (active_key)
  )`,
  `CREATE TABLE IF NOT EXISTS inbox (
    outbox_id int NOT NULL,
    effect_key varchar(255) NOT NULL,
    disposition varchar(16) NOT NULL,
    PRIMARY KEY (outbox_id, effect_key)
  )`,
  `CREATE TABLE IF NOT EXISTS gem_drops (
    payout_key varchar(255) NOT NULL,
    account_id int NOT NULL,
    gem_type varchar(32) NULL,
    PRIMARY KEY (payout_key)
  )`,
];

export async function ensureRosterTables(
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
  } finally {
    await connection.end();
  }
}
