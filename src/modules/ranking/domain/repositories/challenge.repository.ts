import { Challenge } from '../challenge';
import { OwnedHero } from '../owned-hero';

export const CHALLENGE_REPOSITORY = Symbol('ChallengeRepository');

export interface ChallengeRepository {
  save(challenge: Challenge): Promise<Challenge>;
  record(
    home: OwnedHero,
    away: OwnedHero,
    challenge: Challenge,
  ): Promise<Challenge>;
  findByOwnedHeroId(ownedHeroId: number): Promise<Challenge[]>;
}
