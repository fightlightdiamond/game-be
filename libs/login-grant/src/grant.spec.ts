import { GRANT_AMOUNT, runLoginGrant } from './grant';

class Book {
  day: string | null = null;
  opened: string[] = [];
  credits: string[] = [];
  failCredit = false;

  async claim(_accountId: number, day: string): Promise<boolean> {
    if (this.day === day) {
      return Promise.resolve(false);
    }
    this.day = day;
    return Promise.resolve(true);
  }

  async openIfMissing(_accountId: number, key: string): Promise<void> {
    this.opened.push(key);
    return Promise.resolve();
  }

  async credit(_accountId: number, amount: number, key: string): Promise<void> {
    if (this.failCredit) {
      return Promise.reject(new Error('down'));
    }
    if (!this.credits.includes(key)) {
      this.credits.push(`${amount} ${key}`);
    }
    return Promise.resolve();
  }

  async release(_accountId: number, day: string): Promise<void> {
    if (this.day === day) {
      this.day = null;
    }
    return Promise.resolve();
  }
}

describe('login grant', () => {
  it('credits 100 once for the first login of the day', async () => {
    const book = new Book();
    await runLoginGrant(book, 4, '2026-11-28');
    await runLoginGrant(book, 4, '2026-11-28');
    expect(book.opened).toEqual(['open:4']);
    expect(book.credits).toEqual([`${GRANT_AMOUNT} login-grant:4:2026-11-28`]);
    expect(book.day).toBe('2026-11-28');
  });

  it('releases the day when the credit fails so the grant can run again', async () => {
    const book = new Book();
    book.failCredit = true;
    await expect(runLoginGrant(book, 4, '2026-11-28')).rejects.toThrow('down');
    expect(book.day).toBeNull();
    expect(book.credits).toEqual([]);

    book.failCredit = false;
    await runLoginGrant(book, 4, '2026-11-28');
    expect(book.credits).toEqual([`${GRANT_AMOUNT} login-grant:4:2026-11-28`]);
  });
});
