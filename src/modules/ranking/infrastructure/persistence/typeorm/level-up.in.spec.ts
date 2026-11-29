import { InsufficientBalanceException } from '../../../../ledger/domain/insufficient-balance.exception';
import { Ledger } from '../../../../ledger/domain/ledger';
import { OwnedHero } from '../../../domain/owned-hero';
import { levelUpIn } from './level-up.in';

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
  it('debits the current level before it raises the level', async () => {
    const hero = heroAt(0);
    const keys: string[] = [];
    const ledger: Ledger = {
      debit: (_accountId, _amount, key) => {
        keys.push(key);
        return Promise.resolve();
      },
      credit: () => Promise.resolve(),
      openIfMissing: () => Promise.resolve(),
    };

    const saved = await levelUpIn(ledger, hero, 2, (next) =>
      Promise.resolve(next),
    );

    expect(keys).toEqual(['level-up:9:0']);
    expect(saved.level).toBe(1);
  });

  it('leaves the level unchanged when the debit fails', async () => {
    const hero = heroAt(0);
    const ledger: Ledger = {
      debit: () => Promise.reject(new InsufficientBalanceException(4, 2)),
      credit: () => Promise.resolve(),
      openIfMissing: () => Promise.resolve(),
    };

    await expect(
      levelUpIn(ledger, hero, 2, () => Promise.reject(new Error('save'))),
    ).rejects.toBeInstanceOf(InsufficientBalanceException);
    expect(hero.level).toBe(0);
  });
});
