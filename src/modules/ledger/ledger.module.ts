import { Module } from '@nestjs/common';
import { LEDGER } from './domain/ledger';
import { HttpLedger } from './infrastructure/http-ledger';

@Module({
  providers: [{ provide: LEDGER, useClass: HttpLedger }],
  exports: [LEDGER],
})
export class LedgerModule {}
