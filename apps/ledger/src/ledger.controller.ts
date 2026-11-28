import {
  Body,
  Controller,
  NotImplementedException,
  Post,
} from '@nestjs/common';

import type {
  CreditCommand,
  DebitCommand,
  OpenIfMissingCommand,
} from '@bet-herox/contracts';

@Controller()
export class LedgerController {
  @Post('open-if-missing')
  openIfMissing(@Body() command: OpenIfMissingCommand): void {
    void command;
    throw new NotImplementedException();
  }

  @Post('debit')
  debit(@Body() command: DebitCommand): void {
    void command;
    throw new NotImplementedException();
  }

  @Post('credit')
  credit(@Body() command: CreditCommand): void {
    void command;
    throw new NotImplementedException();
  }
}
