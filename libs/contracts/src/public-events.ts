import type { AccountId } from './account-id';

/** The fighter published at open. No stats and no winner. */
export type HouseFighter = {
  id: number;
  name: string;
  element: string;
  position: string;
};

/**
 * Public message for an opened match.
 * The stream keeps the winner and the turn log. This payload does not.
 */
export type BettingOpened = {
  matchId: number;
  fighters: HouseFighter[];
  openedAt: string;
};

export type FightRevealed = {
  matchId: number;
  winnerId: number;
  turns: readonly object[];
  phase: 'Revealed';
};

export type PaidStake = {
  accountId: AccountId;
  stakeAmount: number;
  payout: number;
};

export type RewardsPaid = {
  matchId: number;
  payouts: PaidStake[];
};

export type PublicEvent = BettingOpened | FightRevealed | RewardsPaid;
