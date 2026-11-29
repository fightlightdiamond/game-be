import { Injectable } from '@nestjs/common';
import type { AccountId } from '../../identity/domain/account-id';
import { internalHeaders } from '../../internal-call';
import { Ledger } from '../domain/ledger';
import {
  InsufficientBalanceException,
  MissingBalanceException,
} from '../domain/insufficient-balance.exception';

type RefusalBody = {
  accountId?: number;
  amount?: number;
  error?: string;
};

@Injectable()
export class HttpLedger implements Ledger {
  private readonly origin = (
    process.env.LEDGER_URL ?? 'http://127.0.0.1:3012'
  ).replace(/\/$/, '');

  async debit(
    accountId: AccountId,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/debit', { accountId, amount, idempotencyKey });
  }

  async credit(
    accountId: AccountId,
    amount: number,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/credit', { accountId, amount, idempotencyKey });
  }

  async openIfMissing(
    accountId: AccountId,
    idempotencyKey: string,
  ): Promise<void> {
    await this.post('/open-if-missing', { accountId, idempotencyKey });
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
    const payload = (await response.json()) as RefusalBody;
    if (payload.error === 'insufficient') {
      throw new InsufficientBalanceException(
        Number(payload.accountId),
        Number(payload.amount),
      );
    }
    if (payload.error === 'missing') {
      throw new MissingBalanceException(Number(payload.accountId));
    }
    throw new Error(`Ledger ${path} returned ${response.status}`);
  }
}
