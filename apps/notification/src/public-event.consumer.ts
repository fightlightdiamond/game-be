import { Injectable } from '@nestjs/common';

import {
  InvalidPublicRecord,
  PublicRecord,
  rewardPayouts,
} from '@bet-herox/public-bus';

import { acceptDelivery, Delivery } from './emit';
import { EmittedStore } from './emitted-store';
import { GameGateway } from './game.gateway';

@Injectable()
export class PublicEventConsumer {
  constructor(
    private readonly emitted: EmittedStore,
    private readonly sockets: GameGateway,
  ) {}

  async consume(message: Delivery): Promise<{ emitted: boolean }> {
    const first = await this.emitted.claim(message.kind, message.matchId);
    const socket = acceptDelivery(!first, message);
    if (!socket) {
      return { emitted: false };
    }
    this.sockets.emit(socket);
    return { emitted: true };
  }

  async consumeRecord(record: PublicRecord): Promise<void> {
    const message = deliveryFrom(record);
    if (!message) {
      throw new InvalidPublicRecord();
    }
    const first = await this.emitted.claimInbox(
      record.outboxId,
      message.kind,
      message.matchId,
    );
    const socket = acceptDelivery(!first, message);
    if (socket) {
      this.sockets.emit(socket);
    }
  }
}

function deliveryFrom(record: PublicRecord): Delivery | null {
  const matchId = Number(record.body.matchId);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return null;
  }
  if (record.kind === 'BettingOpened') {
    if (
      !Array.isArray(record.body.fighters) ||
      typeof record.body.openedAt !== 'string'
    ) {
      return null;
    }
    return {
      fighters: record.body.fighters as Array<{
        element: string;
        id: number;
        name: string;
        position: string;
      }>,
      kind: 'BettingOpened',
      matchId,
      openedAt: record.body.openedAt,
    };
  }
  if (record.kind === 'FightRevealed') {
    const winnerId = Number(record.body.winnerId);
    if (
      !Number.isInteger(winnerId) ||
      winnerId <= 0 ||
      !Array.isArray(record.body.turns)
    ) {
      return null;
    }
    return {
      kind: 'FightRevealed',
      matchId,
      phase: 'Revealed',
      turns: record.body.turns as object[],
      winnerId,
    };
  }
  if (record.kind === 'RewardsPaid') {
    if (!rewardPayouts(record.body)) {
      return null;
    }
    return {
      kind: 'RewardsPaid',
      matchId,
      payouts: record.body.payouts as Array<{
        accountId: number;
        payout: number;
        stakeAmount: number;
      }>,
    };
  }
  return null;
}
