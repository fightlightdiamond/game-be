export class OwnedHeroClaimed {
  constructor(
    readonly accountId: number,
    readonly ownedHeroId: number,
    readonly catalogHeroId: number,
  ) {}
}
