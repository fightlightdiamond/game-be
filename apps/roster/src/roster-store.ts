import { Injectable } from '@nestjs/common';
import { DataSource, QueryRunner } from 'typeorm';

import type {
  GemType,
  LevelSaga,
  LevelSagaState,
} from '@bet-herox/roster-level';
import { levelUpGem, versionsHeld } from '@bet-herox/roster-level';

export type HeroRow = {
  accountId: number;
  atk: number;
  atkPoint: number;
  critRate: number;
  critRatePoint: number;
  def: number;
  defPoint: number;
  elo: number;
  heroId: number;
  hp: number;
  hpPoint: number;
  id: number;
  level: number;
  spd: number;
  spdPoint: number;
  version: number;
};

export type ChallengeRow = {
  id: number;
  loser: number;
  participants: Array<{ catalogHeroId: number; ownedHeroId: number }>;
  turnNumber: number;
  turns: object[];
  winner: number;
};

const HERO_COLUMNS = `id, account_id, hero_id, level, atk_point, def_point, hp_point,
  spd_point, crit_rate_point, elo, atk, def, hp, spd, crit_rate, version`;

@Injectable()
export class RosterStore {
  constructor(private readonly dataSource: DataSource) {}

  async findByAccount(accountId: number): Promise<HeroRow | null> {
    const rows = await this.heroes(
      `SELECT ${HERO_COLUMNS} FROM owned_heroes WHERE account_id = ?`,
      [accountId],
    );
    return rows[0] ?? null;
  }

  async findById(id: number): Promise<HeroRow | null> {
    const rows = await this.heroes(
      `SELECT ${HERO_COLUMNS} FROM owned_heroes WHERE id = ?`,
      [id],
    );
    return rows[0] ?? null;
  }

  async insertHero(row: Omit<HeroRow, 'id' | 'version'>): Promise<HeroRow> {
    try {
      const inserted: unknown = await this.dataSource.query(
        `INSERT INTO owned_heroes
          (account_id, hero_id, level, atk_point, def_point, hp_point, spd_point,
           crit_rate_point, elo, atk, def, hp, spd, crit_rate, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          row.accountId,
          row.heroId,
          row.level,
          row.atkPoint,
          row.defPoint,
          row.hpPoint,
          row.spdPoint,
          row.critRatePoint,
          row.elo,
          row.atk,
          row.def,
          row.hp,
          row.spd,
          row.critRate,
        ],
      );
      return await this.findById(insertedId(inserted));
    } catch (error) {
      if (isDuplicate(error)) {
        return null;
      }
      throw error;
    }
  }

  async leaderboard(page: number, limit: number): Promise<HeroRow[]> {
    const offset = (page - 1) * limit;
    return this.heroes(
      `SELECT ${HERO_COLUMNS} FROM owned_heroes ORDER BY elo DESC LIMIT ? OFFSET ?`,
      [limit, offset],
    );
  }

  async writeLevel(
    ownedHeroId: number,
    currentLevel: number,
  ): Promise<{ factPresent: boolean; outcome: 'accepted' | 'refused' }> {
    const updated: unknown = await this.dataSource.query(
      `UPDATE owned_heroes SET level = level + 1, version = version + 1
       WHERE id = ? AND level = ?`,
      [ownedHeroId, currentLevel],
    );
    if (affected(updated) === 1) {
      return { factPresent: true, outcome: 'accepted' };
    }
    const hero = await this.findById(ownedHeroId);
    if (hero && hero.level === currentLevel + 1) {
      return { factPresent: true, outcome: 'accepted' };
    }
    return { factPresent: false, outcome: 'refused' };
  }

  async allocate(
    id: number,
    version: number,
    points: {
      atk: number;
      atkPoint: number;
      critRate: number;
      critRatePoint: number;
      def: number;
      defPoint: number;
      hp: number;
      hpPoint: number;
      spd: number;
      spdPoint: number;
    },
  ): Promise<boolean> {
    const updated: unknown = await this.dataSource.query(
      `UPDATE owned_heroes
       SET atk_point = ?, def_point = ?, hp_point = ?, spd_point = ?, crit_rate_point = ?,
           atk = ?, def = ?, hp = ?, spd = ?, crit_rate = ?, version = version + 1
       WHERE id = ? AND version = ?`,
      [
        points.atkPoint,
        points.defPoint,
        points.hpPoint,
        points.spdPoint,
        points.critRatePoint,
        points.atk,
        points.def,
        points.hp,
        points.spd,
        points.critRate,
        id,
        version,
      ],
    );
    return affected(updated) === 1;
  }

  async recordChallenge(input: {
    awayElo: number;
    awayId: number;
    awayVersion: number;
    homeElo: number;
    homeId: number;
    homeVersion: number;
    loser: number;
    participants: ChallengeRow['participants'];
    turnNumber: number;
    turns: object[];
    winner: number;
  }): Promise<ChallengeRow | null> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const ids = [...new Set([input.homeId, input.awayId])].sort(
        (left, right) => left - right,
      );
      const locked = new Map<number, HeroRow>();
      for (const id of ids) {
        const rows = await this.heroes(
          `SELECT ${HERO_COLUMNS} FROM owned_heroes WHERE id = ? FOR UPDATE`,
          [id],
          runner,
        );
        if (!rows[0]) {
          throw new Error('Owned hero not found');
        }
        locked.set(id, rows[0]);
      }
      const held = versionsHeld(
        { away: input.awayVersion, home: input.homeVersion },
        {
          away: locked.get(input.awayId).version,
          home: locked.get(input.homeId).version,
        },
      );
      if (!held) {
        await runner.commitTransaction();
        return null;
      }
      if (input.awayId === input.homeId) {
        await runner.query(
          'UPDATE owned_heroes SET elo = ?, version = version + 1 WHERE id = ?',
          [input.awayElo, input.homeId],
        );
      } else {
        await runner.query(
          'UPDATE owned_heroes SET elo = ?, version = version + 1 WHERE id = ?',
          [input.homeElo, input.homeId],
        );
        await runner.query(
          'UPDATE owned_heroes SET elo = ?, version = version + 1 WHERE id = ?',
          [input.awayElo, input.awayId],
        );
      }
      const inserted: unknown = await runner.query(
        `INSERT INTO elo_matches
          (hero_info, turns, start_time, turn_number, status, winner, loser, type)
         VALUES (?, ?, ?, ?, 3, ?, ?, 0)`,
        [
          JSON.stringify(input.participants),
          JSON.stringify(input.turns),
          Date.now().toString(),
          input.turnNumber,
          input.winner,
          input.loser,
        ],
      );
      await runner.commitTransaction();
      return {
        id: insertedId(inserted),
        loser: input.loser,
        participants: input.participants,
        turnNumber: input.turnNumber,
        turns: input.turns,
        winner: input.winner,
      };
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  async challengesFor(ownedHeroId: number): Promise<ChallengeRow[]> {
    const rows: Array<{
      hero_info: unknown;
      id: number;
      loser: number;
      turn_number: number;
      turns: unknown;
      winner: number;
    }> = await this.dataSource.query(
      `SELECT id, hero_info, turns, turn_number, winner, loser
       FROM elo_matches
       WHERE winner = ? OR loser = ?`,
      [ownedHeroId, ownedHeroId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      loser: Number(row.loser),
      participants: parseJson(row.hero_info) as ChallengeRow['participants'],
      turnNumber: Number(row.turn_number),
      turns: parseJson(row.turns) as object[],
      winner: Number(row.winner),
    }));
  }

  async insertSaga(
    row: Omit<LevelSaga, 'state'>,
  ): Promise<'exists' | 'inserted'> {
    try {
      await this.dataSource.query(
        `INSERT INTO level_up_sagas
          (owned_hero_id, current_level, account_id, fee, state)
         VALUES (?, ?, ?, ?, 'Started')`,
        [row.ownedHeroId, row.currentLevel, row.accountId, row.fee],
      );
      return 'inserted';
    } catch (error) {
      if (isDuplicate(error)) {
        return 'exists';
      }
      throw error;
    }
  }

  async readSaga(
    ownedHeroId: number,
    currentLevel: number,
  ): Promise<LevelSaga | null> {
    const rows = await this.sagas(
      `SELECT owned_hero_id, current_level, account_id, fee, state
       FROM level_up_sagas
       WHERE owned_hero_id = ? AND current_level = ?
       ORDER BY id DESC`,
      [ownedHeroId, currentLevel],
    );
    return rows.find((row) => row.state !== 'Compensated') ?? rows[0] ?? null;
  }

  async markSaga(
    ownedHeroId: number,
    currentLevel: number,
    state: LevelSagaState,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE level_up_sagas SET state = ?
       WHERE owned_hero_id = ? AND current_level = ? AND state <> 'Compensated'`,
      [state, ownedHeroId, currentLevel],
    );
  }

  async recoverable(): Promise<LevelSaga[]> {
    return this.sagas(
      `SELECT owned_hero_id, current_level, account_id, fee, state
       FROM level_up_sagas WHERE state IN ('Started', 'Debited')`,
      [],
    );
  }

  async levelUpGem(
    accountId: number,
    type: GemType,
    level: number,
    spent: number,
    roll: number,
  ): Promise<{ gained: boolean }> {
    return this.transaction(async (runner) => {
      const rows: Array<{ available_num: number; id: number }> =
        await runner.query(
          `SELECT id, available_num FROM gems
           WHERE account_id = ? AND type = ? AND level = ? FOR UPDATE`,
          [accountId, type, level],
        );
      if (!rows[0]) {
        throw new Error('Not enough gems in storage');
      }
      const next = levelUpGem(Number(rows[0].available_num), spent, roll);
      await runner.query('UPDATE gems SET available_num = ? WHERE id = ?', [
        next.available,
        rows[0].id,
      ]);
      if (!next.gained) {
        return { gained: false };
      }
      await runner.query(
        `INSERT INTO gems (account_id, type, level, available_num)
         VALUES (?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE available_num = available_num + 1`,
        [accountId, type, level + 1],
      );
      return { gained: true };
    });
  }

  async dropOnce(
    payoutKey: string,
    accountId: number,
    type: GemType | null,
  ): Promise<boolean> {
    return this.transaction(async (runner) => {
      const inserted: unknown = await runner.query(
        `INSERT IGNORE INTO gem_drops (payout_key, account_id, gem_type) VALUES (?, ?, ?)`,
        [payoutKey, accountId, type],
      );
      if (affected(inserted) === 0) {
        return false;
      }
      if (type) {
        await runner.query(
          `INSERT INTO gems (account_id, type, level, available_num)
           VALUES (?, ?, 1, 1)
           ON DUPLICATE KEY UPDATE available_num = available_num + 1`,
          [accountId, type],
        );
      }
      return true;
    });
  }

  async dropFromOutbox(
    outboxId: number,
    payoutKey: string,
    accountId: number,
    type: GemType | null,
  ): Promise<void> {
    await this.transaction(async (runner) => {
      const existing: unknown[] = await runner.query(
        'SELECT outbox_id FROM inbox WHERE outbox_id = ? AND effect_key = ? FOR UPDATE',
        [outboxId, payoutKey],
      );
      if (existing[0]) {
        return;
      }
      const inserted: unknown = await runner.query(
        `INSERT IGNORE INTO gem_drops (payout_key, account_id, gem_type) VALUES (?, ?, ?)`,
        [payoutKey, accountId, type],
      );
      if (affected(inserted) === 1 && type) {
        await runner.query(
          `INSERT INTO gems (account_id, type, level, available_num)
           VALUES (?, ?, 1, 1)
           ON DUPLICATE KEY UPDATE available_num = available_num + 1`,
          [accountId, type],
        );
      }
      await runner.query(
        `INSERT INTO inbox (outbox_id, effect_key, disposition) VALUES (?, ?, 'applied')`,
        [outboxId, payoutKey],
      );
    });
  }

  private async transaction<T>(
    body: (runner: QueryRunner) => Promise<T>,
  ): Promise<T> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const result = await body(runner);
      await runner.commitTransaction();
      return result;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  private async heroes(
    sql: string,
    params: number[],
    runner: DataSource | QueryRunner = this.dataSource,
  ): Promise<HeroRow[]> {
    const rows: Array<Record<string, number>> = await runner.query(sql, params);
    return rows.map((row) => ({
      accountId: Number(row.account_id),
      atk: Number(row.atk),
      atkPoint: Number(row.atk_point),
      critRate: Number(row.crit_rate),
      critRatePoint: Number(row.crit_rate_point),
      def: Number(row.def),
      defPoint: Number(row.def_point),
      elo: Number(row.elo),
      heroId: Number(row.hero_id),
      hp: Number(row.hp),
      hpPoint: Number(row.hp_point),
      id: Number(row.id),
      level: Number(row.level),
      spd: Number(row.spd),
      spdPoint: Number(row.spd_point),
      version: Number(row.version),
    }));
  }

  private async sagas(sql: string, params: number[]): Promise<LevelSaga[]> {
    const rows: Array<{
      account_id: number;
      current_level: number;
      fee: number;
      owned_hero_id: number;
      state: LevelSagaState;
    }> = await this.dataSource.query(sql, params);
    return rows.map((row) => ({
      accountId: Number(row.account_id),
      currentLevel: Number(row.current_level),
      fee: Number(row.fee),
      ownedHeroId: Number(row.owned_hero_id),
      state: row.state,
    }));
  }
}

function insertedId(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    insertId?: number;
  };
  const id = Number(row?.insertId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Roster id was not allocated');
  }
  return id;
}

function affected(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    affectedRows?: number;
  };
  return Number(row?.affectedRows ?? 0);
}

function parseJson(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function isDuplicate(error: unknown): boolean {
  const candidates = [error, (error as { driverError?: unknown })?.driverError];
  return candidates.some((candidate) => {
    if (!candidate || typeof candidate !== 'object') {
      return false;
    }
    const row = candidate as { code?: string; errno?: number };
    return row.code === 'ER_DUP_ENTRY' || row.errno === 1062;
  });
}
