import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
} from '@nestjs/common';

import type {
  CreditCommand,
  DebitCommand,
  OpenIfMissingCommand,
  RewardsPaid,
} from '@bet-herox/contracts';
import { parseDeadline } from '@bet-herox/deadline';
import { TRACE_HEADER, traceOf } from '@bet-herox/service-host';

import { CommandRefused, LedgerAccounts } from './ledger-accounts';

@Controller()
export class LedgerController {
  constructor(private readonly accounts: LedgerAccounts) {}

  @Post('open-if-missing')
  @HttpCode(HttpStatus.OK)
  async openIfMissing(
    @Headers(TRACE_HEADER) traceHeader: string | undefined,
    @Body() command: OpenIfMissingCommand,
  ): Promise<{ accepted: true }> {
    this.requireAccount(command.accountId, command.idempotencyKey);
    await this.run(() =>
      this.accounts.openIfMissing(
        command.accountId,
        command.idempotencyKey,
        traceOf(traceHeader),
      ),
    );
    return { accepted: true };
  }

  @Post('debit')
  @HttpCode(HttpStatus.OK)
  async debit(
    @Headers('x-deadline') deadlineHeader: string | undefined,
    @Headers(TRACE_HEADER) traceHeader: string | undefined,
    @Body() command: DebitCommand,
  ): Promise<{ accepted: true }> {
    this.requireAccount(command.accountId, command.idempotencyKey);
    this.requireAmount(command.amount);
    const deadline = parseDeadline(deadlineHeader);
    await this.holdDebit(deadline);
    this.requireDeadline(deadline);
    await this.run(() =>
      this.accounts.debit(
        command.accountId,
        command.amount,
        command.idempotencyKey,
        traceOf(traceHeader),
      ),
    );
    return { accepted: true };
  }

  @Post('rewards-paid')
  @HttpCode(HttpStatus.OK)
  async rewardsPaid(@Body() event: RewardsPaid): Promise<{ accepted: true }> {
    if (!Number.isInteger(event?.matchId) || event.matchId <= 0) {
      throw new HttpException('matchId is required', HttpStatus.BAD_REQUEST);
    }
    for (const payout of event.payouts ?? []) {
      this.requireAccount(
        payout.accountId,
        `payout:${event.matchId}:${payout.accountId}`,
      );
      this.requireAmount(payout.payout);
      await this.run(() =>
        this.accounts.credit(
          payout.accountId,
          payout.payout,
          `payout:${event.matchId}:${payout.accountId}`,
        ),
      );
    }
    return { accepted: true };
  }

  @Post('credit')
  @HttpCode(HttpStatus.OK)
  async credit(
    @Headers(TRACE_HEADER) traceHeader: string | undefined,
    @Body() command: CreditCommand,
  ): Promise<{ accepted: true }> {
    this.requireAccount(command.accountId, command.idempotencyKey);
    this.requireAmount(command.amount);
    await this.run(() =>
      this.accounts.credit(
        command.accountId,
        command.amount,
        command.idempotencyKey,
        traceOf(traceHeader),
      ),
    );
    return { accepted: true };
  }

  private requireDeadline(deadline: number | null): void {
    if (deadline !== null && Date.now() >= deadline) {
      throw new HttpException(
        { error: 'deadline' },
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }
  }

  private async holdDebit(deadline: number | null): Promise<void> {
    const hold = Number(process.env.LEDGER_DEBIT_HOLD_MS ?? 0);
    if (deadline === null || !Number.isFinite(hold) || hold <= 0) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, hold);
    });
  }

  private requireAccount(accountId: number, idempotencyKey: string): void {
    if (!Number.isInteger(accountId) || accountId <= 0) {
      throw new HttpException('accountId is required', HttpStatus.BAD_REQUEST);
    }
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
      throw new HttpException(
        'idempotencyKey is required',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private requireAmount(amount: number): void {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new HttpException(
        'amount must be a non-negative integer',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async run(command: () => Promise<void>): Promise<void> {
    try {
      await command();
    } catch (error) {
      if (error instanceof CommandRefused) {
        throw new HttpException(
          {
            accountId: error.accountId,
            amount: error.amount,
            error: error.reason,
            message: error.message,
          },
          error.reason === 'missing'
            ? HttpStatus.NOT_FOUND
            : HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }
}
