import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import { DeadlineExceeded, parseDeadline } from '@bet-herox/deadline';
import {
  MatchMissing,
  StakeNotAllowed,
  StaleToken,
} from '@bet-herox/match-stream';
import type { PublicRecord } from '@bet-herox/public-bus';
import { newTraceId, TRACE_HEADER, traceOf } from '@bet-herox/service-host';
import { StakeBusy, StakeShed } from '@bet-herox/stake-pressure';

import { QuorumUnavailable } from './etcd-clock';
import { HouseMatches } from './house-matches';
import { LedgerCall } from './ledger-client';
import { OutboxPublisher } from './outbox-publisher';

@Controller()
export class HouseController {
  constructor(
    private readonly matches: HouseMatches,
    private readonly publisher: OutboxPublisher,
  ) {}

  @Post('matches/open')
  @HttpCode(HttpStatus.OK)
  async open(): Promise<{ created: boolean; view: Record<string, unknown> }> {
    return this.matches.open();
  }

  @Post('matches/:id/reveal')
  @HttpCode(HttpStatus.OK)
  async reveal(
    @Param('id') id: string,
    @Body() body: { token?: number },
  ): Promise<{ accepted: true }> {
    try {
      await this.matches.reveal(
        this.requireId(id),
        this.requireToken(body?.token),
      );
      return { accepted: true };
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('matches/:id/settle')
  @HttpCode(HttpStatus.OK)
  async settle(
    @Param('id') id: string,
    @Body() body: { token?: number },
  ): Promise<{ settled: boolean }> {
    try {
      const settled = await this.matches.settle(
        this.requireId(id),
        this.requireToken(body?.token),
      );
      await this.publisher.publishPending();
      return { settled };
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('clock/grant')
  @HttpCode(HttpStatus.OK)
  async grantClock(
    @Body() body: { holder?: string },
  ): Promise<{ token: number }> {
    if (typeof body?.holder !== 'string' || body.holder.length === 0) {
      throw new HttpException('holder is required', HttpStatus.BAD_REQUEST);
    }
    try {
      const grant = await this.matches.grantClock(body.holder);
      if (grant.status !== 'held') {
        throw new HttpException(
          { error: 'waiting', until: grant.until },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      return { token: grant.token };
    } catch (error) {
      if (error instanceof QuorumUnavailable) {
        throw new HttpException(
          { error: 'quorum' },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      throw error;
    }
  }

  @Get('matches/current')
  async current(): Promise<Record<string, unknown> | null> {
    return this.matches.current();
  }

  @Get('matches/history')
  async history(): Promise<Array<Record<string, unknown>>> {
    return this.matches.statistics();
  }

  @Get('matches/statistics')
  async statistics(
    @Query('heroId') heroId?: string,
  ): Promise<Array<Record<string, unknown>>> {
    return this.matches.statistics(heroId ? this.requireId(heroId) : undefined);
  }

  @Get('matches/id/:id')
  async find(@Param('id') id: string): Promise<Record<string, unknown>> {
    const match = await this.matches.find(this.requireId(id));
    if (!match) {
      throw new HttpException(
        { error: 'missing', message: `House match ${id} not found` },
        HttpStatus.NOT_FOUND,
      );
    }
    return match;
  }

  @Post('stakes')
  @HttpCode(HttpStatus.OK)
  async placeStake(
    @Headers('x-deadline') deadlineHeader: string | undefined,
    @Headers(TRACE_HEADER) traceHeader: string | undefined,
    @Body()
    body: {
      accountId: number;
      amount: number;
      heroId: number;
      matchId: number;
    },
  ): Promise<Record<string, unknown>> {
    const traceId = traceOf(traceHeader) ?? newTraceId();
    const started = Date.now();
    let failed = false;
    let deadline = false;
    try {
      if (!Number.isInteger(body?.accountId) || body.accountId <= 0) {
        throw new HttpException(
          'accountId is required',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (!Number.isInteger(body?.matchId) || body.matchId <= 0) {
        throw new HttpException('matchId is required', HttpStatus.BAD_REQUEST);
      }
      if (!Number.isInteger(body?.heroId) || body.heroId <= 0) {
        throw new HttpException('heroId is required', HttpStatus.BAD_REQUEST);
      }
      if (!Number.isInteger(body?.amount) || body.amount < 0) {
        throw new HttpException(
          'amount must be an integer',
          HttpStatus.BAD_REQUEST,
        );
      }
      const stake = await this.matches.placeStake(
        {
          accountId: body.accountId,
          amount: body.amount,
          heroId: body.heroId,
          matchId: body.matchId,
        },
        parseDeadline(deadlineHeader),
        traceId,
      );
      return { ...stake, id: 0, traceId };
    } catch (error) {
      failed = true;
      deadline = error instanceof DeadlineExceeded;
      if (error instanceof DeadlineExceeded) {
        throw new HttpException(
          { error: 'deadline', traceId },
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }
      if (error instanceof StakeBusy) {
        throw new HttpException(
          { error: 'busy', traceId },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      if (error instanceof StakeShed) {
        throw new HttpException(
          { error: 'shed', traceId },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      this.rethrow(error, traceId);
    } finally {
      this.matches.recordStake(Date.now() - started, failed, deadline);
    }
  }

  @Get('stakes/red')
  red(): ReturnType<HouseMatches['redMeter']> {
    return this.matches.redMeter();
  }

  @Get('stakes/meter')
  meter(): ReturnType<HouseMatches['meter']> {
    return this.matches.meter();
  }

  @Get('stakes')
  async stake(
    @Query('accountId') accountId: string,
    @Query('matchId') matchId: string,
  ): Promise<Record<string, unknown> | null> {
    const row = await this.matches.stake(
      this.requireId(accountId),
      this.requireId(matchId),
    );
    return row ? { ...row, id: 0 } : null;
  }

  @Post('outbox/publish')
  @HttpCode(HttpStatus.OK)
  async publish(): Promise<{ accepted: true }> {
    await this.publisher.publishPending();
    return { accepted: true };
  }

  @Post('outbox/replay')
  @HttpCode(HttpStatus.OK)
  async replay(@Body() body: PublicRecord): Promise<{ accepted: true }> {
    await this.publisher.replay(body);
    return { accepted: true };
  }

  private requireToken(value: unknown): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
      throw new HttpException({ error: 'stale' }, HttpStatus.CONFLICT);
    }
    return value;
  }

  private requireId(value: string): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpException('id is required', HttpStatus.BAD_REQUEST);
    }
    return id;
  }

  private rethrow(error: unknown, traceId?: string): never {
    const traced = (body: Record<string, unknown>): Record<string, unknown> =>
      traceId ? { ...body, traceId } : body;
    if (error instanceof StaleToken) {
      throw new HttpException(traced({ error: 'stale' }), HttpStatus.CONFLICT);
    }
    if (error instanceof StakeNotAllowed) {
      throw new HttpException(
        traced({ error: 'refused', message: error.message }),
        HttpStatus.CONFLICT,
      );
    }
    if (error instanceof MatchMissing) {
      throw new HttpException(
        traced({ error: 'missing', message: error.message }),
        HttpStatus.NOT_FOUND,
      );
    }
    if (error instanceof LedgerCall) {
      throw new HttpException(
        traced({ ...error.body }),
        error.reason === 'missing' ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT,
      );
    }
    throw error;
  }
}
