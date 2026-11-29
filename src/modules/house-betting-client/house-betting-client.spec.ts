import { HttpException, HttpStatus } from '@nestjs/common';

import { HouseBettingClient } from './house-betting-client';

describe('HouseBettingClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('includes traceId on local timeout 504 response', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    global.fetch = jest
      .fn()
      .mockRejectedValue(abortErr) as unknown as typeof fetch;

    const client = new HouseBettingClient();
    let caught: unknown;
    try {
      await client.placeStake(7, 10, 3, 50, 'trace-local-123');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    const httpErr = caught as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.GATEWAY_TIMEOUT);
    expect(httpErr.getResponse()).toEqual({
      error: 'deadline',
      traceId: 'trace-local-123',
    });
  });

  it('preserves traceId on 409 refusal, 503 busy/shed, and 504 deadline', async () => {
    const client = new HouseBettingClient();

    for (const [status, body, expectedStatus] of [
      [
        409,
        { error: 'refused', message: 'already staked' },
        HttpStatus.CONFLICT,
      ],
      [409, { error: 'insufficient', amount: 50 }, HttpStatus.CONFLICT],
      [503, { error: 'busy' }, HttpStatus.SERVICE_UNAVAILABLE],
      [504, { error: 'deadline' }, HttpStatus.GATEWAY_TIMEOUT],
    ] as const) {
      global.fetch = jest.fn().mockResolvedValue({
        status,
        text: async () => JSON.stringify(body),
      }) as unknown as typeof fetch;

      let caught: unknown;
      try {
        await client.placeStake(7, 10, 3, 50, 'trace-abc-999');
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(HttpException);
      const httpErr = caught as HttpException;
      expect(httpErr.getStatus()).toBe(expectedStatus);
      expect(httpErr.getResponse()).toMatchObject({
        ...body,
        traceId: 'trace-abc-999',
      });
    }
  });

  it('maps a non-200 house read to 502 without the upstream body', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 500,
      text: async () => JSON.stringify({ error: 'secret table' }),
    }) as unknown as typeof fetch;

    const client = new HouseBettingClient();
    let caught: unknown;
    try {
      await client.current();
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    const httpErr = caught as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(httpErr.getResponse()).toEqual({ error: 'upstream' });
  });
});
