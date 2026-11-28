import { Injectable, NotImplementedException } from '@nestjs/common';

import type { CreditCommand, DebitCommand } from '@bet-herox/contracts';

/** Ledger calls for level-up. The client starts when roster moves here. */
@Injectable()
export class LedgerCommands {
  debit(command: DebitCommand): void {
    void command;
    throw new NotImplementedException();
  }

  credit(command: CreditCommand): void {
    void command;
    throw new NotImplementedException();
  }
}
