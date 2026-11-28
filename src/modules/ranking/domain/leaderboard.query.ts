import { OwnedHero } from './owned-hero';

export const LEADERBOARD_QUERY = Symbol('LEADERBOARD_QUERY');

export interface LeaderboardQuery {
  find(options: { page: number; limit: number }): Promise<OwnedHero[]>;
}
