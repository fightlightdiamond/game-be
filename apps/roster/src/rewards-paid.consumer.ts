import { Injectable, NotImplementedException } from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';

/** Consumes the public payout message. Drop starts when roster moves here. */
@Injectable()
export class RewardsPaidConsumer {
  consume(event: RewardsPaid): void {
    void event;
    throw new NotImplementedException();
  }
}
