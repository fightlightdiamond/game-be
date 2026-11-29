export type Phase = 'Open' | 'Revealed' | 'Settled';

export type FighterCard = {
  element: string;
  id: number;
  name: string;
  position: string;
};

export type StakeFact = {
  accountId: number;
  amount: number;
  heroId: number;
};

export type PaidStake = {
  accountId: number;
  payout: number;
  stakeAmount: number;
};

export type MatchSnapshot = {
  fencingToken: number;
  fighters: FighterCard[];
  loserId: number;
  openedAt: string;
  phase: Phase;
  stakes: StakeFact[];
  turnNumber: number;
  turns: readonly object[];
  version: number;
  winnerId: number;
};

export type StoredMatchEvent = {
  payload: Record<string, unknown>;
  type: 'BettingOpened' | 'FightRevealed' | 'RewardsPaid' | 'StakePlaced';
  version: number;
};

export type PublicMessage =
  | {
      body: {
        matchId: number;
        phase: 'Revealed';
        turns: readonly object[];
        winnerId: number;
      };
      kind: 'FightRevealed';
    }
  | {
      body: { fighters: FighterCard[]; matchId: number; openedAt: string };
      kind: 'BettingOpened';
    }
  | {
      body: { matchId: number; payouts: PaidStake[] };
      kind: 'RewardsPaid';
    };

export type MatchCommand =
  | {
      accountId: number;
      amount: number;
      expectedVersion: number;
      heroId: number;
      matchId: number;
      type: 'stake';
    }
  | {
      expectedVersion: number;
      matchId: number;
      token: number;
      type: 'reveal' | 'settle';
    }
  | {
      fighters: FighterCard[];
      inPlay: boolean;
      loserId: number;
      matchId: number;
      openedAt: string;
      turnNumber: number;
      turns: readonly object[];
      type: 'open';
      winnerId: number;
    };

export type MatchRefusal = 'closed' | 'missing' | 'stake' | 'stale' | 'version';

export class StaleToken extends Error {
  constructor() {
    super('Clock token is stale');
  }
}

export type MatchDecision =
  | {
      event: StoredMatchEvent;
      kind: 'append';
      publicMessage: PublicMessage | null;
      snapshot: MatchSnapshot;
    }
  | { kind: 'refuse'; message: string; reason: MatchRefusal }
  | { kind: 'unchanged' };

export function stakeRefusal(
  snapshot: MatchSnapshot,
  stake: { accountId: number; amount: number; heroId: number },
): string | null {
  if (snapshot.phase !== 'Open') {
    return 'A stake is accepted only while Open';
  }
  if (stake.amount <= 0) {
    return 'A stake amount is greater than 0';
  }
  const onTheCard = snapshot.fighters.some(
    (fighter) => fighter.id === stake.heroId,
  );
  if (!onTheCard) {
    return 'A stake is on one of the two catalog heroes';
  }
  const already = snapshot.stakes.some(
    (existing) => existing.accountId === stake.accountId,
  );
  if (already) {
    return 'An account places one stake on a house match';
  }
  return null;
}

export function decide(
  snapshot: MatchSnapshot | null,
  command: MatchCommand,
): MatchDecision {
  if (command.type === 'open') {
    if (command.inPlay || snapshot) {
      return { kind: 'unchanged' };
    }
    const opened: MatchSnapshot = {
      fencingToken: 0,
      fighters: command.fighters,
      loserId: command.loserId,
      openedAt: command.openedAt,
      phase: 'Open',
      stakes: [],
      turnNumber: command.turnNumber,
      turns: command.turns,
      version: 1,
      winnerId: command.winnerId,
    };
    return {
      kind: 'append',
      event: {
        payload: {
          fighters: command.fighters,
          loserId: command.loserId,
          openedAt: command.openedAt,
          turnNumber: command.turnNumber,
          turns: command.turns,
          winnerId: command.winnerId,
        },
        type: 'BettingOpened',
        version: 1,
      },
      publicMessage: {
        kind: 'BettingOpened',
        body: {
          fighters: command.fighters,
          matchId: command.matchId,
          openedAt: command.openedAt,
        },
      },
      snapshot: opened,
    };
  }
  if (!snapshot) {
    return {
      kind: 'refuse',
      message: `House match ${command.matchId} not found`,
      reason: 'missing',
    };
  }
  if (command.expectedVersion !== snapshot.version) {
    return {
      kind: 'refuse',
      message: `House match ${command.matchId} version moved`,
      reason: 'version',
    };
  }
  if (command.type === 'stake') {
    const message = stakeRefusal(snapshot, command);
    if (message) {
      return { kind: 'refuse', message, reason: 'stake' };
    }
    const stakes = [
      ...snapshot.stakes,
      {
        accountId: command.accountId,
        amount: command.amount,
        heroId: command.heroId,
      },
    ];
    return {
      kind: 'append',
      event: {
        payload: {
          accountId: command.accountId,
          amount: command.amount,
          heroId: command.heroId,
        },
        type: 'StakePlaced',
        version: snapshot.version + 1,
      },
      publicMessage: null,
      snapshot: { ...snapshot, stakes, version: snapshot.version + 1 },
    };
  }
  if (
    !Number.isInteger(command.token) ||
    command.token < 1 ||
    command.token < snapshot.fencingToken
  ) {
    return {
      kind: 'refuse',
      message: 'Clock token is stale',
      reason: 'stale',
    };
  }
  if (command.type === 'reveal') {
    if (snapshot.phase !== 'Open') {
      return { kind: 'unchanged' };
    }
    const next = {
      ...snapshot,
      fencingToken: command.token,
      phase: 'Revealed' as const,
      version: snapshot.version + 1,
    };
    return {
      kind: 'append',
      event: {
        payload: { token: command.token },
        type: 'FightRevealed',
        version: next.version,
      },
      publicMessage: {
        kind: 'FightRevealed',
        body: {
          matchId: command.matchId,
          phase: 'Revealed',
          turns: snapshot.turns,
          winnerId: snapshot.winnerId,
        },
      },
      snapshot: next,
    };
  }
  if (snapshot.phase === 'Settled') {
    return { kind: 'unchanged' };
  }
  if (snapshot.phase !== 'Revealed') {
    return {
      kind: 'refuse',
      message: 'A house match settles from Revealed',
      reason: 'closed',
    };
  }
  const payouts = winningPayouts(snapshot);
  const next = {
    ...snapshot,
    fencingToken: command.token,
    phase: 'Settled' as const,
    version: snapshot.version + 1,
  };
  return {
    kind: 'append',
    event: {
      payload: { payouts, token: command.token },
      type: 'RewardsPaid',
      version: next.version,
    },
    publicMessage: {
      kind: 'RewardsPaid',
      body: { matchId: command.matchId, payouts },
    },
    snapshot: next,
  };
}

export function winningPayouts(snapshot: MatchSnapshot): PaidStake[] {
  return snapshot.stakes
    .filter((stake) => stake.heroId === snapshot.winnerId)
    .map((stake) => ({
      accountId: stake.accountId,
      payout: stake.amount * 2,
      stakeAmount: stake.amount,
    }));
}

export function toPublic(matchId: number, snapshot: MatchSnapshot) {
  const hidden = snapshot.phase === 'Open';
  return {
    fighters: snapshot.fighters,
    id: matchId,
    loserId: hidden ? 0 : snapshot.loserId,
    openedAt: snapshot.openedAt,
    phase: snapshot.phase,
    turnNumber: hidden ? 0 : snapshot.turnNumber,
    turns: hidden ? [] : snapshot.turns,
    winnerId: hidden ? 0 : snapshot.winnerId,
  };
}

/** Rebuilds a snapshot from the stream. The command path does not call this. */
export function fold(events: StoredMatchEvent[]): MatchSnapshot | null {
  const ordered = [...events].sort(
    (left, right) => left.version - right.version,
  );
  let snapshot: MatchSnapshot | null = null;
  for (const event of ordered) {
    if (event.type === 'BettingOpened') {
      snapshot = {
        fencingToken: 0,
        fighters: event.payload.fighters as FighterCard[],
        loserId: Number(event.payload.loserId),
        openedAt: String(event.payload.openedAt),
        phase: 'Open',
        stakes: [],
        turnNumber: Number(event.payload.turnNumber),
        turns: event.payload.turns as object[],
        version: event.version,
        winnerId: Number(event.payload.winnerId),
      };
      continue;
    }
    if (!snapshot) {
      continue;
    }
    if (event.type === 'StakePlaced') {
      snapshot = {
        ...snapshot,
        stakes: [
          ...snapshot.stakes,
          {
            accountId: Number(event.payload.accountId),
            amount: Number(event.payload.amount),
            heroId: Number(event.payload.heroId),
          },
        ],
        version: event.version,
      };
      continue;
    }
    if (event.type === 'FightRevealed') {
      snapshot = {
        ...snapshot,
        fencingToken: Number(event.payload.token ?? snapshot.fencingToken),
        phase: 'Revealed',
        version: event.version,
      };
      continue;
    }
    snapshot = {
      ...snapshot,
      fencingToken: Number(event.payload.token ?? snapshot.fencingToken),
      phase: 'Settled',
      version: event.version,
    };
  }
  return snapshot;
}
