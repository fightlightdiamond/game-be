import { Stake } from './stake';

export const STAKE_QUERY = Symbol('STAKE_QUERY');

export interface StakeQuery {
  findByAccountAndMatch(
    accountId: number,
    matchId: number,
  ): Promise<Stake | null>;
}
