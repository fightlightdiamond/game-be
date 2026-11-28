import { GemType } from '../gem';

export class GemDropped {
  constructor(
    readonly accountId: number,
    readonly type: GemType,
    readonly level: number,
  ) {}
}
