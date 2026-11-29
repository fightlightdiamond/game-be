import { Injectable } from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';
import {
  callBudget,
  DEADLINE_HEADER,
  DeadlineExceeded,
} from '@bet-herox/deadline';
import { internalHeaders } from '@bet-herox/service-host';

import { attemptSignal, DeliveryFailed } from './retry';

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
    deadline: number | null = null,
    traceId: string | null = null,
  ): Promise<void> {
    await this.post(
      '/debit',
      { accountId, amount, idempotencyKey },
      deadline,
      traceId,
    );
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

  private async post(
    path: string,
    body: unknown,
    deadline: number | null = null,
    traceId: string | null = null,
  ): Promise<void> {
    const headers = internalHeaders(
      { 'content-type': 'application/json' },
      traceId,
    );
    const budget = deadline === null ? null : callBudget(deadline);
    if (deadline !== null && budget === null) {
      throw new DeadlineExceeded();
    }
    if (budget !== null) {
      headers[DEADLINE_HEADER] = String(deadline);
    }
    const controller = new AbortController();
    const timer =
      budget === null ? null : setTimeout(() => controller.abort(), budget);
    let response: Response;
    try {
      response = await fetch(`${this.origin}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: timer === null ? attemptSignal() : controller.signal,
      });
    } catch (error) {
      if (deadline !== null && isAbort(error)) {
        throw new DeadlineExceeded('aborted');
      }
      throw error;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
    if (response.status === 200) {
      return;
    }
    const payload = await readBody(response);
    if (payload.error === 'deadline') {
      throw new DeadlineExceeded('answered');
    }
    if (payload.error === 'insufficient' || payload.error === 'missing') {
      throw new LedgerCall(payload.error, payload);
    }
    throw new DeliveryFailed(response.status);
  }
}

function isAbort(error: unknown): boolean {
  const name = (error as { name?: string }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

async function readBody(response: Response): Promise<LedgerCall['body']> {
  try {
    return (await response.json()) as LedgerCall['body'];
  } catch {
    return {};
  }
}
