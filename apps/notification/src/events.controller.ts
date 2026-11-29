import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
} from '@nestjs/common';

import { Delivery } from './emit';
import { PublicEventConsumer } from './public-event.consumer';

@Controller()
export class EventsController {
  constructor(private readonly consumer: PublicEventConsumer) {}

  @Post('events')
  @HttpCode(HttpStatus.OK)
  async events(
    @Body() body: Record<string, unknown>,
  ): Promise<{ accepted: true; emitted: boolean }> {
    const message = parseDelivery(body);
    const result = await this.consumer.consume(message);
    return { accepted: true, emitted: result.emitted };
  }
}

function parseDelivery(body: Record<string, unknown>): Delivery {
  const matchId = Number(body?.matchId);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    throw new HttpException('matchId is required', HttpStatus.BAD_REQUEST);
  }
  if (body?.kind === 'BettingOpened') {
    if (!Array.isArray(body.fighters) || typeof body.openedAt !== 'string') {
      throw new HttpException(
        'fighters and openedAt are required',
        HttpStatus.BAD_REQUEST,
      );
    }
    return {
      fighters: body.fighters as Array<{
        element: string;
        id: number;
        name: string;
        position: string;
      }>,
      kind: 'BettingOpened',
      matchId,
      openedAt: body.openedAt,
    };
  }
  if (body?.kind === 'FightRevealed') {
    const winnerId = Number(body.winnerId);
    if (
      !Number.isInteger(winnerId) ||
      winnerId <= 0 ||
      !Array.isArray(body.turns)
    ) {
      throw new HttpException(
        'winnerId and turns are required',
        HttpStatus.BAD_REQUEST,
      );
    }
    return {
      kind: 'FightRevealed',
      matchId,
      phase: 'Revealed',
      turns: body.turns as object[],
      winnerId,
    };
  }
  if (body?.kind === 'RewardsPaid') {
    if (!Array.isArray(body.payouts)) {
      throw new HttpException('payouts are required', HttpStatus.BAD_REQUEST);
    }
    return {
      kind: 'RewardsPaid',
      matchId,
      payouts: body.payouts as Array<{
        accountId: number;
        payout: number;
        stakeAmount: number;
      }>,
    };
  }
  throw new HttpException('kind is required', HttpStatus.BAD_REQUEST);
}
