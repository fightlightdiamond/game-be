import { createConnection } from 'mysql2/promise';

import type { ServiceDatabase } from '@bet-herox/service-host';

const MONOLITH_DATABASE = 'bet_herox';

const CREATE_HEROES = `
  CREATE TABLE IF NOT EXISTS heroes (
    id int NOT NULL AUTO_INCREMENT,
    acc int NOT NULL DEFAULT 0,
    atk int NOT NULL DEFAULT 0,
    atk_healing int NOT NULL DEFAULT 0,
    cc int NOT NULL DEFAULT 0,
    crit_dmg int NOT NULL DEFAULT 0,
    crit_rate int NOT NULL DEFAULT 0,
    def int NOT NULL DEFAULT 0,
    dodge int NOT NULL DEFAULT 0,
    effect_resistance int NOT NULL DEFAULT 0,
    intrinsic_status int NOT NULL DEFAULT 0,
    element varchar(255) NOT NULL DEFAULT '',
    hp int NOT NULL DEFAULT 0,
    name varchar(255) NOT NULL DEFAULT '',
    position varchar(255) NOT NULL DEFAULT '',
    spd int NOT NULL DEFAULT 0,
    status int NOT NULL DEFAULT 0,
    take_dmg_healing int NOT NULL DEFAULT 0,
    skill text NULL,
    story text NOT NULL,
    guide text NOT NULL,
    createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id)
  )
`;

/** Creates the catalog heroes table and copies rows when the monolith still has them. */
export async function ensureHeroesTable(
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
    await connection.query(CREATE_HEROES);
    const [sources] = await connection.query(
      `SELECT COUNT(*) AS n FROM information_schema.tables
       WHERE table_schema = ? AND table_name = 'heroes'`,
      [MONOLITH_DATABASE],
    );
    const sourceRows = sources as Array<{ n: number }>;
    if (Number(sourceRows[0].n) === 0) {
      return;
    }
    const [counts] = await connection.query('SELECT COUNT(*) AS n FROM heroes');
    const catalogRows = counts as Array<{ n: number }>;
    if (Number(catalogRows[0].n) > 0) {
      return;
    }
    await connection.query(
      `INSERT INTO heroes SELECT * FROM \`${MONOLITH_DATABASE}\`.heroes`,
    );
  } finally {
    await connection.end();
  }
}
