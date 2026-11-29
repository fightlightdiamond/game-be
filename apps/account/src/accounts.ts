import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createConnection } from 'mysql2/promise';
import { DataSource } from 'typeorm';

import { runLoginGrant } from '@bet-herox/login-grant';

import { AccountRow, AccountStore } from './account-store';
import { calendarDay } from './calendar-day';
import { database } from './database';
import { LedgerClient } from './ledger-client';

const MONOLITH_DATABASE = 'bet_herox';

export class InvalidCredentials extends Error {
  constructor() {
    super('Invalid credentials');
  }
}

export class PasswordIncorrect extends Error {
  constructor() {
    super('Password incorrect');
  }
}

export class InvalidEmail extends Error {
  constructor(email: string) {
    super(`Invalid email format: ${email}`);
  }
}

@Injectable()
export class Accounts {
  constructor(
    private readonly store: AccountStore,
    private readonly ledger: LedgerClient,
    private readonly dataSource: DataSource,
  ) {}

  async register(
    email: string,
    password: string,
  ): Promise<Record<string, unknown>> {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new InvalidEmail(email);
    }
    const salt = await bcrypt.genSalt();
    const passwordHash = await bcrypt.hash(password, salt);
    const saved = await this.store.insert({
      confirmed: false,
      email,
      password: passwordHash,
      role: 'user',
    });
    return accountView(saved);
  }

  async signIn(
    email: string,
    password: string,
  ): Promise<{ email: string; id: number; role: string }> {
    const account = await this.store.findByEmail(email);
    if (!account) {
      throw new InvalidCredentials();
    }
    const valid = await bcrypt.compare(password, account.password);
    if (!valid) {
      throw new PasswordIncorrect();
    }
    await runLoginGrant(
      {
        claim: (accountId, day) => this.store.claimDay(accountId, day),
        credit: (accountId, amount, key) =>
          this.ledger.credit(accountId, amount, key),
        openIfMissing: (accountId, key) =>
          this.ledger.openIfMissing(accountId, key),
        release: (accountId, day) => this.store.releaseDay(accountId, day),
      },
      account.id,
      calendarDay(new Date()),
    );
    return { email: account.email, id: account.id, role: account.role };
  }

  async profile(id: number): Promise<Record<string, unknown> | null> {
    const account = await this.store.findById(id);
    return account ? accountView(account) : null;
  }

  async seedFromMonolith(): Promise<void> {
    const connection = await createConnection({
      host: database.host,
      password: database.password,
      port: database.port,
      user: database.username,
    });
    try {
      if (!(await tableExists(connection, 'accounts'))) {
        return;
      }
      const [rows] = await connection.query(
        `SELECT id, email, password, role, confirmed
         FROM \`${MONOLITH_DATABASE}\`.accounts`,
      );
      const accounts = rows as Array<{
        confirmed: number;
        email: string;
        id: number;
        password: string;
        role: string;
      }>;
      for (const account of accounts) {
        const existing = await this.dataSource.query(
          'SELECT id FROM accounts WHERE id = ?',
          [account.id],
        );
        if ((existing as unknown[]).length > 0) {
          continue;
        }
        await this.store.insertWithId({
          confirmed: Boolean(account.confirmed),
          email: account.email,
          id: Number(account.id),
          password: account.password,
          role: account.role ?? 'user',
        });
      }
      if (!(await tableExists(connection, 'addresses'))) {
        return;
      }
      const [addresses] = await connection.query(
        `SELECT account_id, street, city, country
         FROM \`${MONOLITH_DATABASE}\`.addresses`,
      );
      const stored = addresses as Array<{
        account_id: number;
        city: string;
        country: string;
        street: string;
      }>;
      for (const address of stored) {
        await this.store.saveAddress(Number(address.account_id), {
          city: address.city,
          country: address.country,
          street: address.street,
        });
      }
    } finally {
      await connection.end();
    }
  }
}

function accountView(row: AccountRow): Record<string, unknown> {
  return {
    id: row.id,
    passwordHash: row.password,
    role: row.role,
    confirmedEmail: row.confirmed,
    address: row.address,
    email: { value: row.email },
  };
}

async function tableExists(
  connection: {
    query: (sql: string, values: string[]) => Promise<unknown>;
  },
  table: string,
): Promise<boolean> {
  const [tables] = (await connection.query(
    `SELECT COUNT(*) AS n FROM information_schema.tables
     WHERE table_schema = ? AND table_name = ?`,
    [MONOLITH_DATABASE, table],
  )) as [Array<{ n: number }>];
  return Number(tables[0].n) > 0;
}
