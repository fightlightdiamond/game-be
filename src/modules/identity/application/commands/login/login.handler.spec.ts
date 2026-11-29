import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Account } from '../../../domain/account';
import { Clock } from '../../../domain/clock';
import { Role } from '../../../domain/role';
import { GrantedDay } from '../../../domain/granted-day';
import { Ledger } from '../../../../ledger/domain/ledger';
import { AccountRepository } from '../../../domain/repositories/account.repository';
import { PasswordHasher } from '../../../infrastructure/auth/password-hasher';
import { LoginCommand } from './login.command';
import { LoginHandler } from './login.handler';

const day = new Date('2026-11-28T04:00:00.000Z');

function account(): Account {
  return new Account(4, 'a@b.c', 'hash', Role.USER, true, null);
}

class Days implements GrantedDay {
  value: string | null = null;

  async claim(_accountId: number, today: string): Promise<boolean> {
    if (this.value === today) {
      return Promise.resolve(false);
    }
    this.value = today;
    return Promise.resolve(true);
  }

  async release(_accountId: number, today: string): Promise<void> {
    if (this.value === today) {
      this.value = null;
    }
    return Promise.resolve();
  }
}

describe('LoginHandler', () => {
  const clock: Clock = { now: () => day };
  const accounts: AccountRepository = {
    findById: () => Promise.resolve(account()),
    findByEmail: () => Promise.resolve(account()),
    save: (saved) => Promise.resolve(saved),
  };
  const hasher = {
    compare: () => Promise.resolve(true),
    hash: () => Promise.resolve('hash'),
  } as unknown as PasswordHasher;
  const jwt = {
    signAsync: () => Promise.resolve('token'),
  } as unknown as JwtService;
  const config = { get: () => 'secret' } as unknown as ConfigService;

  function handler(days: Days, steps: string[]) {
    const ledger: Ledger = {
      debit: () => Promise.resolve(),
      openIfMissing: (_id, key) => {
        steps.push(`open ${key}`);
        return Promise.resolve();
      },
      credit: (_id, amount, key) => {
        steps.push(`credit ${amount} ${key}`);
        return Promise.resolve();
      },
    };
    return new LoginHandler(accounts, hasher, jwt, config, clock, days, ledger);
  }

  it('credits 100 on the first login of the day and not on the second', async () => {
    const days = new Days();
    const steps: string[] = [];
    const login = handler(days, steps);

    await login.execute(new LoginCommand('a@b.c', 'secret'));
    await login.execute(new LoginCommand('a@b.c', 'secret'));

    expect(steps).toEqual([
      'open open:4',
      'credit 100 login-grant:4:2026-11-28',
    ]);
  });

  it('does not keep the day when the credit fails', async () => {
    const days = new Days();
    const ledger: Ledger = {
      debit: () => Promise.resolve(),
      openIfMissing: () => Promise.resolve(),
      credit: () => Promise.reject(new Error('down')),
    };
    const login = new LoginHandler(
      accounts,
      hasher,
      jwt,
      config,
      clock,
      days,
      ledger,
    );

    await expect(
      login.execute(new LoginCommand('a@b.c', 'secret')),
    ).rejects.toThrow('down');
    expect(days.value).toBeNull();
  });
});
