import { droppedType } from './rules';
import { LevelSaga, LevelSagaPorts } from './saga';

import {
  levelUpKey,
  levelUpRefundKey,
  resumeLevelUp,
  runLevelUp,
  versionsHeld,
} from './index';

describe('runLevelUp', () => {
  it('debits once and raises the level by 1 when two calls race', async () => {
    const book = new Book();
    await Promise.all([
      runLevelUp(book.ports, 9, 4),
      runLevelUp(book.ports, 9, 4),
    ]);

    expect(book.debits).toEqual([levelUpKey(9, 0)]);
    expect(book.credits).toEqual([]);
    expect(book.level).toBe(1);
    expect(book.rows[0].state).toBe('Completed');
  });

  it('refunds once when the new level is absent and the write is refused', async () => {
    const book = new Book();
    book.refuseWrite = true;
    await expect(runLevelUp(book.ports, 9, 4)).rejects.toThrow(
      'The level was not raised',
    );

    expect(book.debits).toEqual([levelUpKey(9, 0)]);
    expect(book.credits).toEqual([levelUpRefundKey(9, 0)]);
    expect(book.level).toBe(0);
    await resumeLevelUp(book.ports, book.rows[0]);
    expect(book.credits).toEqual([levelUpRefundKey(9, 0)]);
  });

  it('refuses another account before debit', async () => {
    const book = new Book();
    await expect(runLevelUp(book.ports, 9, 8)).rejects.toThrow('Forbidden');
    expect(book.debits).toEqual([]);
    expect(book.rows).toHaveLength(0);
  });
});

describe('versionsHeld', () => {
  it('lets one challenge record when two read the same version', async () => {
    const table = new ChallengeTable();
    const read = { away: 1, home: 1 };
    const results = await Promise.all([table.record(read), table.record(read)]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(table.challenges).toBe(1);
    expect(table.homeElo).toBe(1610);
    expect(table.awayElo).toBe(1590);
  });
});

describe('droppedType', () => {
  it('drops once for a payout key', () => {
    const seen = new Set<string>();
    const keys: string[] = [];
    const drop = (key: string) => {
      if (seen.has(key)) {
        return null;
      }
      seen.add(key);
      keys.push(key);
      return droppedType(1, 0);
    };

    expect(drop('payout:7:3')).toBe('HP');
    expect(drop('payout:7:3')).toBeNull();
    expect(keys).toEqual(['payout:7:3']);
  });
});

class Book {
  credits: string[] = [];
  debits: string[] = [];
  level = 0;
  refuseWrite = false;
  rows: LevelSaga[] = [];
  private tail: Promise<void> = Promise.resolve();

  ports: LevelSagaPorts = {
    credit: (_accountId, _amount, key) => {
      if (!this.credits.includes(key)) {
        this.credits.push(key);
      }
      return Promise.resolve();
    },
    debit: (_accountId, _amount, key) => {
      this.debits.push(key);
      return Promise.resolve();
    },
    insertStarted: (row) =>
      this.serialize(() => {
        const active = this.rows.find(
          (existing) =>
            existing.ownedHeroId === row.ownedHeroId &&
            existing.currentLevel === row.currentLevel &&
            existing.state !== 'Compensated',
        );
        if (active) {
          return 'exists' as const;
        }
        this.rows.push({ ...row, state: 'Started' });
        return 'inserted' as const;
      }),
    mark: (ownedHeroId, currentLevel, state) => {
      const row = this.rows.find(
        (existing) =>
          existing.ownedHeroId === ownedHeroId &&
          existing.currentLevel === currentLevel,
      );
      row.state = state;
      return Promise.resolve();
    },
    readHero: () => Promise.resolve({ accountId: 4, level: this.level }),
    readSaga: (ownedHeroId, currentLevel) =>
      Promise.resolve(
        this.rows.find(
          (row) =>
            row.ownedHeroId === ownedHeroId &&
            row.currentLevel === currentLevel &&
            row.state !== 'Compensated',
        ) ??
          this.rows.find(
            (row) =>
              row.ownedHeroId === ownedHeroId &&
              row.currentLevel === currentLevel,
          ) ??
          null,
      ),
    writeLevel: (_ownedHeroId, currentLevel) => {
      if (this.refuseWrite) {
        return Promise.resolve({
          factPresent: false,
          outcome: 'refused' as const,
        });
      }
      if (this.level === currentLevel + 1) {
        return Promise.resolve({
          factPresent: true,
          outcome: 'accepted' as const,
        });
      }
      if (this.level !== currentLevel) {
        return Promise.resolve({
          factPresent: false,
          outcome: 'refused' as const,
        });
      }
      this.level += 1;
      return Promise.resolve({
        factPresent: true,
        outcome: 'accepted' as const,
      });
    },
  };

  private async serialize<T>(body: () => T): Promise<T> {
    const run = this.tail.then(body);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}

class ChallengeTable {
  awayElo = 1600;
  awayVersion = 1;
  challenges = 0;
  homeElo = 1600;
  homeVersion = 1;
  private tail: Promise<void> = Promise.resolve();

  async record(read: { away: number; home: number }): Promise<boolean> {
    return this.serialize(() => {
      const locked = { away: this.awayVersion, home: this.homeVersion };
      if (!versionsHeld(read, locked)) {
        return false;
      }
      this.homeElo += 10;
      this.awayElo -= 10;
      this.homeVersion += 1;
      this.awayVersion += 1;
      this.challenges += 1;
      return true;
    });
  }

  private async serialize<T>(body: () => T): Promise<T> {
    const run = this.tail.then(body);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
