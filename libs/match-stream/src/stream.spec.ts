import {
  debitKey,
  refundKey,
  resumeStake,
  runPlaceStake,
  SagaRow,
  StakeSagaPorts,
} from './saga';
import {
  decide,
  fold,
  MatchCommand,
  MatchSnapshot,
  StoredMatchEvent,
} from './stream';

const fighters = [
  { element: 'fire', id: 4, name: 'Fenrir', position: 'front' },
  { element: 'dark', id: 9, name: 'Hell', position: 'back' },
];

function openCommand(inPlay: boolean): MatchCommand {
  return {
    fighters,
    inPlay,
    loserId: 4,
    matchId: 7,
    openedAt: '1000',
    turnNumber: 2,
    turns: [{ turnNumber: 1 }],
    type: 'open',
    winnerId: 9,
  };
}

describe('match stream', () => {
  it('does not open a second match while one is in play', () => {
    const first = decide(null, openCommand(false));
    const second = decide(null, openCommand(true));

    expect(first.kind).toBe('append');
    expect(second).toEqual({ kind: 'unchanged' });
  });

  it('keeps the winner on the stream and off the public message', () => {
    const decision = decide(null, openCommand(false));
    if (decision.kind !== 'append') {
      throw new Error('expected append');
    }

    expect(decision.event.payload.winnerId).toBe(9);
    expect(decision.event.payload.turns).toEqual([{ turnNumber: 1 }]);
    expect(decision.publicMessage.kind).toBe('BettingOpened');
    expect(decision.publicMessage.body).toEqual({
      fighters,
      matchId: 7,
      openedAt: '1000',
    });
    expect(Object.keys(decision.publicMessage.body)).not.toContain('winnerId');
    expect(Object.keys(decision.publicMessage.body)).not.toContain('turns');
  });

  it('reveals the stored result and does not take a new one', () => {
    const opened = decide(null, openCommand(false));
    if (opened.kind !== 'append') {
      throw new Error('expected append');
    }
    const revealed = decide(opened.snapshot, {
      expectedVersion: opened.snapshot.version,
      matchId: 7,
      token: 1,
      type: 'reveal',
    });
    if (revealed.kind !== 'append') {
      throw new Error('expected append');
    }

    expect(revealed.publicMessage).toEqual({
      kind: 'FightRevealed',
      body: {
        matchId: 7,
        phase: 'Revealed',
        turns: [{ turnNumber: 1 }],
        winnerId: 9,
      },
    });
    expect(
      decide(revealed.snapshot, {
        expectedVersion: revealed.snapshot.version,
        matchId: 7,
        token: 1,
        type: 'reveal',
      }),
    ).toEqual({ kind: 'unchanged' });
  });

  it('pays amount × 2 once', () => {
    let snapshot = append(null, openCommand(false));
    snapshot = append(snapshot, {
      accountId: 3,
      amount: 10,
      expectedVersion: snapshot.version,
      heroId: 9,
      matchId: 7,
      type: 'stake',
    });
    snapshot = append(snapshot, {
      expectedVersion: snapshot.version,
      matchId: 7,
      token: 1,
      type: 'reveal',
    });
    const settled = decide(snapshot, {
      expectedVersion: snapshot.version,
      matchId: 7,
      token: 1,
      type: 'settle',
    });
    if (settled.kind !== 'append') {
      throw new Error('expected append');
    }

    expect(settled.publicMessage).toEqual({
      kind: 'RewardsPaid',
      body: {
        matchId: 7,
        payouts: [{ accountId: 3, payout: 20, stakeAmount: 10 }],
      },
    });
    expect(
      decide(settled.snapshot, {
        expectedVersion: settled.snapshot.version,
        matchId: 7,
        token: 1,
        type: 'settle',
      }),
    ).toEqual({ kind: 'unchanged' });
  });

  it('rejects a clock token older than the one stored with the phase', () => {
    const opened = append(null, openCommand(false));
    const revealed = decide(opened, {
      expectedVersion: opened.version,
      matchId: 7,
      token: 11,
      type: 'reveal',
    });
    if (revealed.kind !== 'append') {
      throw new Error('expected append');
    }

    expect(revealed.snapshot.phase).toBe('Revealed');
    expect(revealed.snapshot.fencingToken).toBe(11);
    expect(
      decide(revealed.snapshot, {
        expectedVersion: revealed.snapshot.version,
        matchId: 7,
        token: 10,
        type: 'reveal',
      }),
    ).toMatchObject({ kind: 'refuse', reason: 'stale' });
    expect(
      decide(revealed.snapshot, {
        expectedVersion: revealed.snapshot.version,
        matchId: 7,
        token: 10,
        type: 'settle',
      }),
    ).toMatchObject({ kind: 'refuse', reason: 'stale' });
    expect(revealed.snapshot.phase).toBe('Revealed');
    expect(
      decide(revealed.snapshot, {
        expectedVersion: revealed.snapshot.version,
        matchId: 7,
        token: 11,
        type: 'reveal',
      }),
    ).toEqual({ kind: 'unchanged' });
  });

  it('rebuilds the snapshot from the stream', () => {
    const events: StoredMatchEvent[] = [];
    let snapshot: MatchSnapshot | null = null;
    const commands: MatchCommand[] = [
      openCommand(false),
      {
        accountId: 3,
        amount: 10,
        expectedVersion: 1,
        heroId: 9,
        matchId: 7,
        type: 'stake',
      },
      { expectedVersion: 2, matchId: 7, token: 1, type: 'reveal' },
    ];
    for (const command of commands) {
      const decision = decide(snapshot, command);
      if (decision.kind !== 'append') {
        throw new Error('expected append');
      }
      events.push(decision.event);
      snapshot = decision.snapshot;
    }

    expect(fold(events)).toEqual(snapshot);
  });
});

describe('placeStake saga', () => {
  it('debits once and appends one stake when two calls race', async () => {
    const book = new Book();
    await Promise.all([
      runPlaceStake(book.ports, stake()),
      runPlaceStake(book.ports, stake()),
    ]);

    expect(book.debits).toEqual([debitKey(7, 3)]);
    expect(book.credits).toEqual([]);
    expect(book.stakes).toHaveLength(1);
    expect(book.rows[0].state).toBe('Completed');
  });

  it('refunds once when the append is refused and the stake is absent', async () => {
    const book = new Book();
    book.allowBeforeAppend = true;
    await expect(runPlaceStake(book.ports, stake())).rejects.toThrow(
      'A stake is accepted only while Open',
    );

    expect(book.debits).toEqual([debitKey(7, 3)]);
    expect(book.credits).toEqual([refundKey(7, 3)]);
    expect(book.stakes).toHaveLength(0);
    await resumeStake(book.ports, book.rows[0]);
    expect(book.credits).toEqual([refundKey(7, 3)]);
  });
});

function stake() {
  return { accountId: 3, amount: 10, heroId: 9, matchId: 7 };
}

function append(
  snapshot: MatchSnapshot | null,
  command: MatchCommand,
): MatchSnapshot {
  const decision = decide(snapshot, command);
  if (decision.kind !== 'append') {
    throw new Error('expected append');
  }
  return decision.snapshot;
}

class Book {
  credits: string[] = [];
  debits: string[] = [];
  phase: 'Open' | 'Revealed' = 'Open';
  allowBeforeAppend = false;
  rows: SagaRow[] = [];
  stakes: Array<{ accountId: number }> = [];
  private tail: Promise<void> = Promise.resolve();

  ports: StakeSagaPorts = {
    appendStake: (row) => {
      if (this.phase !== 'Open') {
        const present = this.stakes.some(
          (stake) => stake.accountId === row.accountId,
        );
        return Promise.resolve({
          factPresent: present,
          outcome: present ? 'accepted' : 'refused',
        });
      }
      this.stakes.push({ accountId: row.accountId });
      return Promise.resolve({ factPresent: true, outcome: 'accepted' });
    },
    credit: (_accountId, _amount, key) => {
      if (!this.credits.includes(key)) {
        this.credits.push(key);
      }
      return Promise.resolve();
    },
    debit: (_accountId, _amount, key) => {
      this.debits.push(key);
      if (this.allowBeforeAppend) {
        this.phase = 'Revealed';
      }
      return Promise.resolve();
    },
    insertStarted: (row) =>
      this.serialize(() => {
        const active = this.rows.find(
          (existing) =>
            existing.matchId === row.matchId &&
            existing.accountId === row.accountId &&
            existing.state !== 'Compensated',
        );
        if (active) {
          return 'exists' as const;
        }
        this.rows.push({ ...row, state: 'Started' });
        return 'inserted' as const;
      }),
    mark: (matchId, accountId, state) => {
      const row = this.rows.find(
        (existing) =>
          existing.matchId === matchId && existing.accountId === accountId,
      );
      row.state = state;
      return Promise.resolve();
    },
    readMatch: () => {
      if (this.allowBeforeAppend && this.phase === 'Open') {
        return Promise.resolve(this.snapshot());
      }
      if (this.phase !== 'Open') {
        return Promise.resolve({
          ...this.snapshot(),
          phase: 'Revealed' as const,
        });
      }
      return Promise.resolve(this.snapshot());
    },
    readSaga: (matchId, accountId) =>
      Promise.resolve(
        this.rows.find(
          (row) =>
            row.matchId === matchId &&
            row.accountId === accountId &&
            row.state !== 'Compensated',
        ) ??
          this.rows.find(
            (row) => row.matchId === matchId && row.accountId === accountId,
          ) ??
          null,
      ),
  };

  private snapshot(): MatchSnapshot {
    return {
      fencingToken: 0,
      fighters,
      loserId: 4,
      openedAt: '1000',
      phase: 'Open',
      stakes: [],
      turnNumber: 2,
      turns: [],
      version: 1,
      winnerId: 9,
    };
  }

  private async serialize<T>(body: () => T): Promise<T> {
    const run = this.tail.then(body);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
