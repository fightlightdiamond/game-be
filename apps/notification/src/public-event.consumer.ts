import { Injectable, NotImplementedException } from '@nestjs/common';

import type { PublicEvent } from '@bet-herox/contracts';

/** Consumes the three public events. Emit starts when the broker is wired. */
@Injectable()
export class PublicEventConsumer {
  consume(event: PublicEvent): void {
    void event;
    throw new NotImplementedException();
  }
}
