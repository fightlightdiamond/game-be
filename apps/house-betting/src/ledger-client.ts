import { Injectable } from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';

export class LedgerCall extends Error {
  constructor(
    readonly reason: 'insufficient' | 'missing',
    readonly body: {
      accountId?: number;
      amount?: number;
      error?: string;
      message?: string;
    },
  ) {
    super(body.message ?? reason);
  }
}

@Injectable()
export class LedgerClient {
  private readonly origin = (
    process.env.LEDGER_URL ?? 'http://127.0.0.1:3012'
  ).replace(/\/$/, '');

  async debit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/debit', { accountId, amount, idempotencyKey });
  }

  async credit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/credit', { accountId, amount, idempotencyKey });
  }

  async rewardsPaid(event: RewardsPaid): Promise<void> {
    await this.post('/rewards-paid', event);
  }

  private async post(path: string, body: unknown): Promise<void> {
    const response = await fetch(`${this.origin}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status === 200) {
      return;
    }
    const payload = (await response.json()) as LedgerCall['body'];
    if (payload.error === 'insufficient' || payload.error === 'missing') {
      throw new LedgerCall(payload.error, payload);
    }
    throw new Error(`Ledger ${path} returned ${response.status}`);
  }
}
