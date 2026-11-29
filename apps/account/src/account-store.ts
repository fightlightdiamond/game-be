import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type AccountRow = {
  address: { city: string; country: string; street: string } | null;
  confirmed: boolean;
  email: string;
  id: number;
  password: string;
  role: string;
};

type StoredAccount = {
  confirmed: number;
  email: string;
  id: number;
  password: string;
  role: string;
};

@Injectable()
export class AccountStore {
  constructor(private readonly dataSource: DataSource) {}

  async findByEmail(email: string): Promise<AccountRow | null> {
    const rows = (await this.dataSource.query(
      'SELECT id, email, password, role, confirmed FROM accounts WHERE email = ? LIMIT 1',
      [email],
    )) as StoredAccount[];
    return rows[0] ? this.withAddress(rows[0]) : null;
  }

  async findById(id: number): Promise<AccountRow | null> {
    const rows = (await this.dataSource.query(
      'SELECT id, email, password, role, confirmed FROM accounts WHERE id = ? LIMIT 1',
      [id],
    )) as StoredAccount[];
    return rows[0] ? this.withAddress(rows[0]) : null;
  }

  async insert(input: {
    confirmed: boolean;
    email: string;
    password: string;
    role: string;
  }): Promise<AccountRow> {
    const inserted: unknown = await this.dataSource.query(
      'INSERT INTO accounts (email, password, role, confirmed) VALUES (?, ?, ?, ?)',
      [input.email, input.password, input.role, input.confirmed ? 1 : 0],
    );
    const saved = await this.findById(insertedId(inserted));
    if (!saved) {
      throw new Error('Account insert did not return an id');
    }
    return saved;
  }

  async insertWithId(input: {
    confirmed: boolean;
    email: string;
    id: number;
    password: string;
    role: string;
  }): Promise<void> {
    await this.dataSource.query(
      'INSERT INTO accounts (id, email, password, role, confirmed) VALUES (?, ?, ?, ?, ?)',
      [
        input.id,
        input.email,
        input.password,
        input.role,
        input.confirmed ? 1 : 0,
      ],
    );
  }

  async claimDay(accountId: number, day: string): Promise<boolean> {
    const updated: unknown = await this.dataSource.query(
      `UPDATE accounts
       SET granted_on = ?
       WHERE id = ? AND (granted_on IS NULL OR granted_on <> ?)`,
      [day, accountId, day],
    );
    return affected(updated) === 1;
  }

  async releaseDay(accountId: number, day: string): Promise<void> {
    await this.dataSource.query(
      'UPDATE accounts SET granted_on = NULL WHERE id = ? AND granted_on = ?',
      [accountId, day],
    );
  }

  async saveAddress(
    accountId: number,
    address: { city: string; country: string; street: string },
  ): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO addresses (account_id, street, city, country)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE street = VALUES(street), city = VALUES(city), country = VALUES(country)`,
      [accountId, address.street, address.city, address.country],
    );
  }

  private async withAddress(row: StoredAccount): Promise<AccountRow> {
    const addresses = (await this.dataSource.query(
      'SELECT street, city, country FROM addresses WHERE account_id = ? LIMIT 1',
      [row.id],
    )) as Array<{ city: string; country: string; street: string }>;
    return {
      address: addresses[0] ?? null,
      confirmed: Boolean(row.confirmed),
      email: row.email,
      id: Number(row.id),
      password: row.password,
      role: row.role,
    };
  }
}

function insertedId(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    insertId?: number;
  };
  const id = Number(row?.insertId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Account insert did not return an id');
  }
  return id;
}

function affected(result: unknown): number {
  const row = (Array.isArray(result) ? result[0] : result) as {
    affectedRows?: number;
  };
  return Number(row?.affectedRows ?? 0);
}
