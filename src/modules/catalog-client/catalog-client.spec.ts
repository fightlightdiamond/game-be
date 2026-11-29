import { HttpException, HttpStatus } from '@nestjs/common';

import { CatalogClient } from './catalog-client';

describe('CatalogClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('maps a non-200 catalog read to 502 without the upstream body', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 503,
      text: async () => 'database down',
    }) as unknown as typeof fetch;

    const client = new CatalogClient();
    let caught: unknown;
    try {
      await client.publishedHeroes();
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    const httpErr = caught as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(httpErr.getResponse()).toEqual({ error: 'upstream' });
  });
});
