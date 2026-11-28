export class PointsAllocated {
  constructor(
    readonly accountId: number,
    readonly ownedHeroId: number,
    readonly atk: number,
    readonly def: number,
    readonly hp: number,
    readonly spd: number,
    readonly critRate: number,
  ) {}
}
