export class ChallengeCompleted {
  constructor(
    readonly challengeId: number,
    readonly accountId: number,
    readonly homeOwnedHeroId: number,
    readonly awayOwnedHeroId: number,
    readonly winnerId: number,
    readonly loserId: number,
    readonly homeElo: number,
    readonly awayElo: number,
  ) {}
}
