import { Injectable, NotImplementedException } from '@nestjs/common';

import type { CreditCommand, OpenIfMissingCommand } from '@bet-herox/contracts';

/** Ledger calls for the login grant. The client starts when account moves here. */
@Injectable()
export class LoginGrantLedger {
  openIfMissing(command: OpenIfMissingCommand): void {
    void command;
    throw new NotImplementedException();
  }

  credit(command: CreditCommand): void {
    void command;
    throw new NotImplementedException();
  }
}
