import { Injectable, NotImplementedException } from '@nestjs/common';

import type { PublicEvent } from '@bet-herox/contracts';

/** Holds the public message. Publishing starts when the match moves here. */
@Injectable()
export class PublicOutbox {
  publish(event: PublicEvent): void {
    void event;
    throw new NotImplementedException();
  }
}
