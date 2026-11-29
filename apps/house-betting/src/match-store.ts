import { Injectable } from '@nestjs/common';
import { DataSource, QueryRunner } from 'typeorm';

import {
  decide,
  grantLease,
  MatchCommand,
  MatchDecision,
  MatchSnapshot,
  PublicMessage,
  StoredMatchEvent,
  toPublic,
} from '@bet-herox/match-stream';
import type { LeaseGrant, SagaRow, SagaState } from '@bet-herox/match-stream';

type SnapshotRow = {
  fencing_token?: number;
  match_id: number;
  payload: unknown;
};

@Injectable()
export class MatchStore {
  constructor(private readonly dataSource: DataSource) {}

  async open(command: {
    fighters: MatchSnapshot['fighters'];
    loserId: number;
    openedAt: string;
    turnNumber: number;
    turns: readonly object[];
    winnerId: number;
  }): Promise<{
    created: boolean;
    matchId: number;
    view: ReturnType<typeof toPublic>;
  }> {
    return this.locked('house-match', async (runner) => {
      const current = await this.inPlay(runner);
      if (current) {
        return {
          created: false,
          matchId: current.matchId,
          view: toPublic(current.matchId, current.snapshot),
        };
      }
      const inserted: unknown = await runner.query(
        'INSERT INTO match_seq VALUES (NULL)',
      );
      const matchId = insertedId(inserted);
      const decision = decide(null, {
        ...command,
        inPlay: false,
        matchId,
        type: 'open',
      });
      await this.persist(runner, matchId, decision);
      if (decision.kind !== 'append') {
        throw new Error('Opening a free match did not append');
      }
      return {
        created: true,
        matchId,
        view: toPublic(matchId, decision.snapshot),
      };
    });
  }

  async load(matchId: number): Promise<MatchSnapshot | null> {
    const rows: SnapshotRow[] = await this.dataSource.query(
      'SELECT match_id, payload, fencing_token FROM match_snapshots WHERE match_id = ?',
      [matchId],
    );
    return rows[0] ? parseSnapshot(rows[0]) : null;
  }

  async grantClock(holder: string): Promise<LeaseGrant> {
    return this.locked('clock-lease', async (runner) => {
      await runner.query(
        `INSERT INTO clock_lease (id, token, holder, until_ms)
         VALUES (1, 0, '', 0)
         ON DUPLICATE KEY UPDATE id = id`,
      );
      const rows: Array<{ holder: string; token: number; until_ms: number }> =
        await runner.query(
          'SELECT token, holder, until_ms FROM clock_lease WHERE id = 1 FOR UPDATE',
        );
      const current = rows[0];
      const grant = grantLease(
        {
          holder: String(current.holder),
          token: Number(current.token),
          until: Number(current.until_ms),
        },
        holder,
        Date.now(),
      );
      if (grant.status !== 'held') {
        return grant;
      }
      await runner.query(
        'UPDATE clock_lease SET token = ?, holder = ?, until_ms = ? WHERE id = 1',
        [grant.row.token, grant.row.holder, grant.row.until],
      );
      return grant;
    });
  }

  async current(): Promise<ReturnType<typeof toPublic> | null> {
    const rows: SnapshotRow[] = await this.dataSource.query(
      `SELECT match_id, payload FROM match_snapshots
       WHERE phase IN ('Open', 'Revealed')
       ORDER BY match_id DESC LIMIT 1`,
    );
    if (!rows[0]) {
      return null;
    }
    return toPublic(Number(rows[0].match_id), parseSnapshot(rows[0]));
  }

  async find(matchId: number): Promise<ReturnType<typeof toPublic> | null> {
    const snapshot = await this.load(matchId);
    return snapshot ? toPublic(matchId, snapshot) : null;
  }

  async openedMatches(): Promise<
    Array<{
      fighters: MatchSnapshot['fighters'];
      loserId: number;
      winnerId: number;
    }>
  > {
    const rows: SnapshotRow[] = await this.dataSource.query(
      'SELECT match_id, payload FROM match_snapshots ORDER BY match_id',
    );
    return rows.map((row) => {
      const snapshot = parseSnapshot(row);
      return {
        fighters: snapshot.fighters,
        loserId: snapshot.loserId,
        winnerId: snapshot.winnerId,
      };
    });
  }

  async apply(
    matchId: number,
    command: Exclude<MatchCommand, { type: 'open' }>,
  ): Promise<MatchDecision> {
    return this.locked(`house-match:${matchId}`, async (runner) => {
      const snapshot = await this.snapshotForUpdate(runner, matchId);
      const decision = decide(snapshot, {
        ...command,
        expectedVersion: snapshot ? snapshot.version : command.expectedVersion,
      });
      await this.persist(runner, matchId, decision);
      return decision;
    });
  }

  async events(matchId: number): Promise<StoredMatchEvent[]> {
    const rows: Array<{ payload: unknown; type: string; version: number }> =
      await this.dataSource.query(
        'SELECT version, type, payload FROM match_events WHERE match_id = ? ORDER BY version',
        [matchId],
      );
    return rows.map((row) => ({
      payload: parseJson(row.payload) as Record<string, unknown>,
      type: row.type as StoredMatchEvent['type'],
      version: Number(row.version),
    }));
  }

  async insertSaga(
    row: Omit<SagaRow, 'state'>,
  ): Promise<'exists' | 'inserted'> {
    try {
      await this.dataSource.query(
        `INSERT INTO stake_sagas (match_id, account_id, hero_id, amount, state)
         VALUES (?, ?, ?, ?, 'Started')`,
        [row.matchId, row.accountId, row.heroId, row.amount],
      );
      return 'inserted';
    } catch (error) {
      if (isDuplicate(error)) {
        return 'exists';
      }
      throw error;
    }
  }

  async readSaga(matchId: number, accountId: number): Promise<SagaRow | null> {
    const rows = await this.sagaRows(
      `SELECT match_id, account_id, hero_id, amount, state
       FROM stake_sagas
       WHERE match_id = ? AND account_id = ?
       ORDER BY id DESC`,
      [matchId, accountId],
    );
    return rows.find((row) => row.state !== 'Compensated') ?? rows[0] ?? null;
  }

  async mark(
    matchId: number,
    accountId: number,
    state: SagaState,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE stake_sagas SET state = ?
       WHERE match_id = ? AND account_id = ? AND state <> 'Compensated'`,
      [state, matchId, accountId],
    );
  }

  async recoverable(): Promise<SagaRow[]> {
    return this.sagaRows(
      `SELECT match_id, account_id, hero_id, amount, state
       FROM stake_sagas WHERE state IN ('Started', 'Debited')`,
      [],
    );
  }

  async unpublished(): Promise<
    Array<{
      attempts: number;
      id: number;
      kind: PublicMessage['kind'];
      payload: Record<string, unknown>;
    }>
  > {
    const rows: Array<{
      attempts: number;
      id: number;
      kind: string;
      payload: unknown;
    }> = await this.dataSource.query(
      `SELECT id, kind, payload, attempts FROM public_outbox
       WHERE published_at IS NULL
         AND disposition = 'pending'
         AND (next_attempt_at IS NULL OR next_attempt_at <= UTC_TIMESTAMP(3))
       ORDER BY id`,
    );
    return rows.map((row) => ({
      attempts: Number(row.attempts),
      id: Number(row.id),
      kind: row.kind as PublicMessage['kind'],
      payload: parseJson(row.payload) as Record<string, unknown>,
    }));
  }

  async markPublished(id: number): Promise<void> {
    await this.dataSource.query(
      'UPDATE public_outbox SET published_at = CURRENT_TIMESTAMP WHERE id = ? AND published_at IS NULL',
      [id],
    );
  }

  async schedule(id: number, attempts: number, delayMs: number): Promise<void> {
    await this.dataSource.query(
      `UPDATE public_outbox
       SET attempts = ?,
           next_attempt_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? MICROSECOND)
       WHERE id = ? AND disposition = 'pending' AND published_at IS NULL`,
      [attempts, delayMs * 1000, id],
    );
  }

  async setDisposition(
    id: number,
    disposition: 'parked' | 'quarantined' | 'refused',
    attempts?: number,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE public_outbox
       SET disposition = ?, attempts = COALESCE(?, attempts), next_attempt_at = NULL
       WHERE id = ? AND published_at IS NULL`,
      [disposition, attempts ?? null, id],
    );
  }

  private async inPlay(
    runner: QueryRunner,
  ): Promise<{ matchId: number; snapshot: MatchSnapshot } | null> {
    const rows: SnapshotRow[] = await runner.query(
      `SELECT match_id, payload FROM match_snapshots
       WHERE phase IN ('Open', 'Revealed')
       ORDER BY match_id DESC LIMIT 1`,
    );
    if (!rows[0]) {
      return null;
    }
    return {
      matchId: Number(rows[0].match_id),
      snapshot: parseSnapshot(rows[0]),
    };
  }

  private async snapshotForUpdate(
    runner: QueryRunner,
    matchId: number,
  ): Promise<MatchSnapshot | null> {
    const rows: SnapshotRow[] = await runner.query(
      'SELECT match_id, payload, fencing_token FROM match_snapshots WHERE match_id = ? FOR UPDATE',
      [matchId],
    );
    return rows[0] ? parseSnapshot(rows[0]) : null;
  }

  private async persist(
    runner: QueryRunner,
    matchId: number,
    decision: MatchDecision,
  ): Promise<void> {
    if (decision.kind !== 'append') {
      return;
    }
    await runner.query(
      `INSERT INTO match_events (match_id, version, type, payload) VALUES (?, ?, ?, ?)`,
      [
        matchId,
        decision.event.version,
        decision.event.type,
        JSON.stringify(decision.event.payload),
      ],
    );
    await runner.query(
      `INSERT INTO match_snapshots (match_id, version, phase, payload, fencing_token)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE version = VALUES(version), phase = VALUES(phase), payload = VALUES(payload), fencing_token = VALUES(fencing_token)`,
      [
        matchId,
        decision.snapshot.version,
        decision.snapshot.phase,
        JSON.stringify(decision.snapshot),
        decision.snapshot.fencingToken,
      ],
    );
    if (decision.publicMessage) {
      await this.writeOutbox(runner, matchId, decision.publicMessage);
    }
  }

  private async writeOutbox(
    runner: QueryRunner,
    matchId: number,
    message: PublicMessage,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO public_outbox (match_id, kind, payload) VALUES (?, ?, ?)`,
      [matchId, message.kind, JSON.stringify(message.body)],
    );
  }

  private async sagaRows(sql: string, params: number[]): Promise<SagaRow[]> {
    const rows: Array<{
      account_id: number;
      amount: number;
      hero_id: number;
      match_id: number;
      state: SagaState;
    }> = await this.dataSource.query(sql, params);
    return rows.map((row) => ({
      accountId: Number(row.account_id),
      amount: Number(row.amount),
      heroId: Number(row.hero_id),
      matchId: Number(row.match_id),
      state: row.state,
    }));
  }

  private async locked<T>(
    name: string,
    body: (runner: QueryRunner) => Promise<T>,
  ): Promise<T> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    let locked = false;
    try {
      const lockRows: Array<{ locked: number }> = await runner.query(
        'SELECT GET_LOCK(?, 10) AS locked',
        [name],
      );
      if (Number(lockRows[0].locked) !== 1) {
        throw new Error(`House match lock timed out: ${name}`);
      }
      locked = true;
      const result = await body(runner);
      await runner.commitTransaction();
      return result;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      if (locked) {
        await runner.query('SELECT RELEASE_LOCK(?)', [name]);
      }
      await runner.release();
    }
  }
}

function insertedId(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    insertId?: number;
  };
  const id = Number(row?.insertId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('House match id was not allocated');
  }
  return id;
}

function parseSnapshot(row: {
  fencing_token?: number;
  payload: unknown;
}): MatchSnapshot {
  const snapshot = parseJson(row.payload) as MatchSnapshot;
  const stored = Number(row.fencing_token);
  snapshot.fencingToken = Number.isInteger(stored)
    ? stored
    : Number(snapshot.fencingToken) || 0;
  return snapshot;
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
