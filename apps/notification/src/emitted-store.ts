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
}

function affected(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    affectedRows?: number;
  };
  return Number(row?.affectedRows ?? 0);
}
