import { GemType } from '../gem';

export class GemLevelUpFinished {
  constructor(
    readonly accountId: number,
    readonly type: GemType,
    readonly level: number,
    readonly spent: number,
    readonly gained: boolean,
  ) {}
}
