export type Delivery =
  | {
      fighters: Array<{
        element: string;
        id: number;
        name: string;
        position: string;
      }>;
      kind: 'BettingOpened';
      matchId: number;
      openedAt: string;
    }
  | {
      kind: 'FightRevealed';
      matchId: number;
      phase: 'Revealed';
      turns: object[];
      winnerId: number;
    }
  | {
      kind: 'RewardsPaid';
      matchId: number;
      payouts: Array<{
        accountId: number;
        payout: number;
        stakeAmount: number;
      }>;
    };

export type SocketEmit = {
  data: Record<string, unknown>;
  event: 'betting' | 'matching' | 'reward';
  room: 'all' | 'match';
};

export function toSocket(message: Delivery): SocketEmit {
  if (message.kind === 'BettingOpened') {
    return {
      data: {
        fighters: message.fighters,
        matchId: message.matchId,
        openedAt: message.openedAt,
      },
      event: 'betting',
      room: 'match',
    };
  }
  if (message.kind === 'FightRevealed') {
    return {
      data: {
        matchId: message.matchId,
        phase: message.phase,
        turns: message.turns,
        winnerId: message.winnerId,
      },
      event: 'matching',
      room: 'match',
    };
  }
  return {
    data: {
      matchId: message.matchId,
      payouts: message.payouts,
    },
    event: 'reward',
    room: 'all',
  };
}

export function acceptDelivery(
  alreadyRecorded: boolean,
  message: Delivery,
): SocketEmit | null {
  if (alreadyRecorded) {
    return null;
  }
  return toSocket(message);
}
