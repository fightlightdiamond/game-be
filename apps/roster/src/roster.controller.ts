import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';
import {
  GEM_TYPES,
  OwnedHeroForbidden,
  OwnedHeroMissing,
  type GemType,
} from '@bet-herox/roster-level';

import { LedgerCall } from './ledger-client';
import {
  CatalogHeroMissing,
  ChallengerMissing,
  CompetitorMissing,
  RosterService,
  SecondHero,
  VersionMoved,
} from './roster.service';

@Controller()
export class RosterController {
  constructor(private readonly roster: RosterService) {}

  @Get('owned-heroes')
  async hero(@Query('accountId') accountId: string) {
    return this.roster.heroOf(this.requireId(accountId));
  }

  @Post('owned-heroes/claim')
  @HttpCode(HttpStatus.OK)
  async claim(
    @Body() body: { accountId: number; heroId: number },
  ): Promise<Record<string, unknown>> {
    try {
      return await this.roster.claim(
        this.requireId(String(body.accountId)),
        this.requireId(String(body.heroId)),
      );
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('owned-heroes/:id/level-up')
  @HttpCode(HttpStatus.OK)
  async levelUp(
    @Param('id') id: string,
    @Body() body: { accountId: number },
  ): Promise<Record<string, unknown>> {
    try {
      return await this.roster.levelUp(
        this.requireId(id),
        this.requireId(String(body.accountId)),
      );
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('owned-heroes/:id/allocate')
  @HttpCode(HttpStatus.OK)
  async allocate(
    @Param('id') id: string,
    @Body()
    body: {
      accountId: number;
      atk: number;
      critRate: number;
      def: number;
      hp: number;
      spd: number;
    },
  ): Promise<Record<string, unknown>> {
    try {
      return await this.roster.allocate(
        this.requireId(id),
        this.requireId(String(body.accountId)),
        body,
      );
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('challenges')
  @HttpCode(HttpStatus.OK)
  async challenge(
    @Body() body: { accountId: number; competitorId: number },
  ): Promise<Record<string, unknown>> {
    try {
      return await this.roster.challenge(
        this.requireId(String(body.accountId)),
        this.requireId(String(body.competitorId)),
      );
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Get('challenges')
  async history(@Query('accountId') accountId: string) {
    return this.roster.history(this.requireId(accountId));
  }

  @Get('leaderboard')
  async leaderboard(@Query('page') page = '1', @Query('limit') limit = '20') {
    return this.roster.leaderboard(this.requireId(page), this.requireId(limit));
  }

  @Post('gems/level-up')
  @HttpCode(HttpStatus.OK)
  async levelUpGem(
    @Body()
    body: {
      accountId: number;
      level: number;
      spent: number;
      type: GemType;
    },
  ): Promise<{ gained: boolean }> {
    if (!GEM_TYPES.includes(body.type)) {
      throw new HttpException('type is required', HttpStatus.BAD_REQUEST);
    }
    try {
      return await this.roster.levelUpGem(
        this.requireId(String(body.accountId)),
        body.type,
        this.requireId(String(body.level)),
        this.requireId(String(body.spent)),
      );
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('rewards-paid')
  @HttpCode(HttpStatus.OK)
  async rewardsPaid(@Body() event: RewardsPaid): Promise<{ accepted: true }> {
    if (!Number.isInteger(event?.matchId) || event.matchId <= 0) {
      throw new HttpException('matchId is required', HttpStatus.BAD_REQUEST);
    }
    await this.roster.rewardsPaid(event);
    return { accepted: true };
  }

  private requireId(value: string): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpException('id is required', HttpStatus.BAD_REQUEST);
    }
    return id;
  }

  private rethrow(error: unknown): never {
    if (error instanceof SecondHero) {
      throw new HttpException(
        { error: 'second-hero', message: error.message },
        HttpStatus.CONFLICT,
      );
    }
    if (error instanceof OwnedHeroForbidden) {
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }
    if (
      error instanceof OwnedHeroMissing ||
      error instanceof CatalogHeroMissing ||
      error instanceof ChallengerMissing ||
      error instanceof CompetitorMissing
    ) {
      throw new HttpException(
        { error: 'missing', message: error.message },
        HttpStatus.NOT_FOUND,
      );
    }
    if (error instanceof VersionMoved) {
      throw new HttpException(
        { error: 'version', message: error.message },
        HttpStatus.CONFLICT,
      );
    }
    if (error instanceof LedgerCall) {
      throw new HttpException(
        error.body,
        error.reason === 'missing' ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT,
      );
    }
    if (
      error instanceof Error &&
      error.message === 'Skill points cannot be negative'
    ) {
      throw new HttpException(
        { error: 'points', message: error.message },
        HttpStatus.CONFLICT,
      );
    }
    if (
      error instanceof Error &&
      error.message.startsWith('Skill point allocation')
    ) {
      throw new HttpException(
        { error: 'cap', message: error.message },
        HttpStatus.CONFLICT,
      );
    }
    if (
      error instanceof Error &&
      error.message === 'Not enough gems in storage'
    ) {
      throw new HttpException(
        { error: 'gems', message: error.message },
        HttpStatus.CONFLICT,
      );
    }
    throw error;
  }
}
