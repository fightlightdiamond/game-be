import { Turn } from '../../combat/domain/value-objects/turn';

export type ChallengeParticipant = {
  ownedHeroId: number;
  catalogHeroId: number;
};

export class Challenge {
  constructor(
    readonly id: number,
    readonly participants: readonly [
      ChallengeParticipant,
      ChallengeParticipant,
    ],
    readonly turns: readonly Turn[],
    readonly turnNumber: number,
    readonly winner: number,
    readonly loser: number,
  ) {}

  static create(
    participants: [ChallengeParticipant, ChallengeParticipant],
    turns: readonly Turn[],
    turnNumber: number,
    winner: number,
    loser: number,
  ): Challenge {
    return new Challenge(0, participants, turns, turnNumber, winner, loser);
  }
}
