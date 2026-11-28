import { InsufficientBalanceException } from '../../../../ledger/domain/insufficient-balance.exception';
import { OwnedHero } from '../../../domain/owned-hero';
import { levelUpIn, Sql } from './level-up.in';

function heroAt(level: number): OwnedHero {
  return OwnedHero.reconstitute(
    9,
    4,
    7,
    level,
    0,
    0,
    0,
    0,
    0,
    1600,
    1000,
    200,
    10000,
    200,
    20,
  );
}

describe('levelUpIn', () => {
  it('debits before it raises the level', async () => {
    const hero = heroAt(0);
    let levelWhenDebited = -1;
    const sql: Sql = () => {
      levelWhenDebited = hero.level;
      return Promise.resolve({ affectedRows: 1 });
    };

    const saved = await levelUpIn(sql, hero, 2, (next) =>
      Promise.resolve(next),
    );

    expect(levelWhenDebited).toBe(0);
    expect(saved.level).toBe(1);
  });

  it('leaves the level unchanged when the debit fails', async () => {
    const hero = heroAt(0);
    const sql: Sql = () =>
      Promise.resolve({
        affectedRows: 0,
      });

    await expect(
      levelUpIn(sql, hero, 2, () => Promise.reject(new Error('save'))),
    ).rejects.toBeInstanceOf(InsufficientBalanceException);
    expect(hero.level).toBe(0);
  });
});
