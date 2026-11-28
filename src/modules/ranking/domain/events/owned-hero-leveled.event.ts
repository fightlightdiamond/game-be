export class OwnedHeroLeveled {
  constructor(
    readonly accountId: number,
    readonly ownedHeroId: number,
    readonly level: number,
    readonly fee: number,
  ) {}
}
