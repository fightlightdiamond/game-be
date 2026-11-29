import { HttpException, HttpStatus } from '@nestjs/common';

import { RosterClient } from './roster-client';

describe('RosterClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('maps second-hero refusal to HTTP 409 { error: "second-hero" }', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 409,
      text: async () => JSON.stringify({ error: 'second-hero' }),
    }) as unknown as typeof fetch;

    const client = new RosterClient();
    let caught: unknown;
    try {
      await client.claim(7, 1);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    const httpErr = caught as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(httpErr.getResponse()).toEqual({ error: 'second-hero' });
  });

  it('maps ledger and roster refusals to the service body', async () => {
    const client = new RosterClient();
    const cases = [
      ['insufficient', 409, HttpStatus.CONFLICT],
      ['missing', 404, HttpStatus.NOT_FOUND],
      ['cap', 409, HttpStatus.CONFLICT],
      ['points', 409, HttpStatus.CONFLICT],
      ['gems', 409, HttpStatus.CONFLICT],
    ] as const;

    for (const [error, status, expected] of cases) {
      const body = { error, message: error, accountId: 7, amount: 2 };
      global.fetch = jest.fn().mockResolvedValue({
        status,
        text: async () => JSON.stringify(body),
      }) as unknown as typeof fetch;
      let caught: unknown;
      try {
        await client.levelUp(3, 7);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(HttpException);
      const httpErr = caught as HttpException;
      expect(httpErr.getStatus()).toBe(expected);
      expect(httpErr.getResponse()).toEqual(body);
    }
  });
});
