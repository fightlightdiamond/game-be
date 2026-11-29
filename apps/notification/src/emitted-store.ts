import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class EmittedStore {
  constructor(private readonly dataSource: DataSource) {}

  async claim(kind: string, matchId: number): Promise<boolean> {
    const inserted: unknown = await this.dataSource.query(
      'INSERT IGNORE INTO emitted (kind, match_id) VALUES (?, ?)',
      [kind, matchId],
    );
    return affected(inserted) === 1;
  }

  async claimInbox(
    outboxId: number,
    kind: string,
    matchId: number,
  ): Promise<boolean> {
    const effectKey = `${kind}:${matchId}`;
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const existing: unknown[] = await runner.query(
        'SELECT outbox_id FROM inbox WHERE outbox_id = ? AND effect_key = ? FOR UPDATE',
        [outboxId, effectKey],
      );
      if (existing[0]) {
        await runner.commitTransaction();
        return false;
      }
      const inserted: unknown = await runner.query(
        'INSERT IGNORE INTO emitted (kind, match_id) VALUES (?, ?)',
        [kind, matchId],
      );
      await runner.query(
        `INSERT INTO inbox (outbox_id, effect_key, disposition) VALUES (?, ?, 'applied')`,
        [outboxId, effectKey],
      );
      await runner.commitTransaction();
      return affected(inserted) === 1;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }
}

function affected(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    affectedRows?: number;
  };
  return Number(row?.affectedRows ?? 0);
}
