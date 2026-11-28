import type { AccountId } from './account-id';

/** Opens a missing balance. The key travels with the command. */
export type OpenIfMissingCommand = {
  accountId: AccountId;
  idempotencyKey: string;
};

/** Subtracts an amount. The key travels with the command. */
export type DebitCommand = {
  accountId: AccountId;
  amount: number;
  idempotencyKey: string;
};

/** Adds an amount. The key travels with the command. */
export type CreditCommand = {
  accountId: AccountId;
  amount: number;
  idempotencyKey: string;
};
