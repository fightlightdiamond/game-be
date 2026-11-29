import type { AccountId } from '../../identity/domain/account-id';

export const LEDGER = Symbol('LEDGER');

/** Money of one account. Callers pass the amount and the idempotency key. */
export interface Ledger {
  debit(
    accountId: AccountId,
    amount: number,
    idempotencyKey: string,
  ): Promise<void>;
  credit(
    accountId: AccountId,
    amount: number,
    idempotencyKey: string,
  ): Promise<void>;
  openIfMissing(accountId: AccountId, idempotencyKey: string): Promise<void>;
}
