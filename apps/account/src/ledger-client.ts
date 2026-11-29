import { Injectable } from '@nestjs/common';

import { internalHeaders } from '@bet-herox/service-host';

@Injectable()
export class LedgerClient {
  private readonly origin = (
    process.env.LEDGER_URL ?? 'http://127.0.0.1:3012'
  ).replace(/\/$/, '');

  async openIfMissing(
    accountId: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/open-if-missing', { accountId, idempotencyKey });
  }

  async credit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/credit', { accountId, amount, idempotencyKey });
  }

  private async post(
    path: string,
    body: Record<string, number | string>,
  ): Promise<void> {
    const response = await fetch(`${this.origin}${path}`, {
      method: 'POST',
      headers: internalHeaders({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    });
    if (response.status === 200) {
      return;
    }
    throw new Error(`Ledger ${path} returned ${response.status}`);
  }
}
