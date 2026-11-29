import { Injectable } from '@nestjs/common';
import { createConnection } from 'mysql2/promise';
import { DataSource } from 'typeorm';

import {
  Command,
  decide,
  refusalMessage,
  seedCommands,
  Snapshot,
} from '@bet-herox/ledger-stream';

import { database } from './database';

const MONOLITH_DATABASE = 'bet_herox';

export class CommandRefused extends Error {
  constructor(
    readonly reason: 'insufficient' | 'missing',
    readonly accountId: number,
    readonly amount: number,
  ) {
    super(refusalMessage(reason, accountId, amount));
  }
}

@Injectable()
export class LedgerAccounts {
  constructor(private readonly dataSource: DataSource) {}

  async openIfMissing(
    accountId: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.execute({ accountId, idempotencyKey, type: 'open' });
  }

  async debit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.execute({ accountId, amount, idempotencyKey, type: 'debit' });
  }

  async credit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.execute({ accountId, amount, idempotencyKey, type: 'credit' });
  }

  async seedFromMonolith(): Promise<void> {
    const connection = await createConnection({
      host: database.host,
      password: database.password,
      port: database.port,
      user: database.username,
    });
    try {
      const [tables] = await connection.query(
        `SELECT COUNT(*) AS n FROM information_schema.tables
         WHERE table_schema = ? AND table_name = 'accounts'`,
        [MONOLITH_DATABASE],
      );
      const found = tables as Array<{ n: number }>;
      if (Number(found[0].n) === 0) {
        return;
      }
      const [rows] = await connection.query(
        `SELECT id, balance FROM \`${MONOLITH_DATABASE}\`.accounts WHERE balance IS NOT NULL`,
      );
      const accounts = rows as Array<{ balance: number; id: number }>;
      for (const account of accounts) {
        const existing = await this.dataSource.query(
          'SELECT account_id FROM ledger_snapshots WHERE account_id = ?',
          [account.id],
        );
        if ((existing as unknown[]).length > 0) {
          continue;
        }
        for (const command of seedCommands(
          account.id,
          Number(account.balance),
        )) {
          await this.execute(command);
        }
      }
    } finally {
      await connection.end();
    }
  }

  private async execute(command: Command): Promise<void> {
    const lock = `ledger:${command.accountId}`;
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    let locked = false;
    try {
      const lockRows: Array<{ locked: number }> = await runner.query(
        'SELECT GET_LOCK(?, 10) AS locked',
        [lock],
      );
      if (Number(lockRows[0].locked) !== 1) {
        throw new Error(
          `Ledger lock timed out for account ${command.accountId}`,
        );
      }
      locked = true;
      const snapRows: Array<{ amount: number; version: number }> =
        await runner.query(
          'SELECT amount, version FROM ledger_snapshots WHERE account_id = ? FOR UPDATE',
          [command.accountId],
        );
      const keyRows: unknown[] = await runner.query(
        'SELECT version FROM ledger_events WHERE account_id = ? AND idempotency_key = ?',
        [command.accountId, command.idempotencyKey],
      );
      const snapshot: Snapshot | null = snapRows[0]
        ? {
            amount: Number(snapRows[0].amount),
            version: Number(snapRows[0].version),
          }
        : null;
      const decision = decide(snapshot, keyRows.length > 0, command);
      if (decision.kind === 'refuse') {
        const amount = command.type === 'open' ? 0 : command.amount;
        throw new CommandRefused(decision.reason, command.accountId, amount);
      }
      if (decision.kind === 'append') {
        await runner.query(
          `INSERT INTO ledger_events (account_id, version, type, amount, idempotency_key)
           VALUES (?, ?, ?, ?, ?)`,
          [
            decision.event.accountId,
            decision.event.version,
            decision.event.type,
            decision.event.amount,
            decision.event.idempotencyKey,
          ],
        );
        await runner.query(
          `INSERT INTO ledger_snapshots (account_id, amount, version)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE amount = VALUES(amount), version = VALUES(version)`,
          [
            command.accountId,
            decision.snapshot.amount,
            decision.snapshot.version,
          ],
        );
      }
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      if (locked) {
        await runner.query('SELECT RELEASE_LOCK(?)', [lock]);
      }
      await runner.release();
    }
  }
}
