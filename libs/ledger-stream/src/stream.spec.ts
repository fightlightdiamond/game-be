import {
  Command,
  decide,
  fold,
  refusalMessage,
  seedCommands,
  Snapshot,
  StoredEvent,
} from './stream';

class MemoryLedger {
  private readonly events: StoredEvent[] = [];
  private readonly snapshots = new Map<number, Snapshot>();
  private readonly tails = new Map<number, Promise<void>>();

  snapshot(accountId: number): Snapshot | null {
    return this.snapshots.get(accountId) ?? null;
  }

  eventsOf(accountId: number): StoredEvent[] {
    return this.events.filter((event) => event.accountId === accountId);
  }

  async execute(command: Command): Promise<void> {
    const previous = this.tails.get(command.accountId) ?? Promise.resolve();
    const run = previous.then(() => this.apply(command));
    this.tails.set(
      command.accountId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    await run;
  }

  private apply(command: Command): void {
    const snapshot = this.snapshots.get(command.accountId) ?? null;
    const keyExists = this.events.some(
      (event) =>
        event.accountId === command.accountId &&
        event.idempotencyKey === command.idempotencyKey,
    );
    const decision = decide(snapshot, keyExists, command);
    if (decision.kind === 'refuse') {
      const amount = command.type === 'open' ? 0 : command.amount;
      throw new Error(
        refusalMessage(decision.reason, command.accountId, amount),
      );
    }
    if (decision.kind === 'append') {
      this.events.push(decision.event);
      this.snapshots.set(command.accountId, decision.snapshot);
    }
  }
}

describe('ledger stream', () => {
  it('lets one of two concurrent debits through and leaves the snapshot non-negative', async () => {
    const ledger = new MemoryLedger();
    await ledger.execute({
      accountId: 1,
      idempotencyKey: 'open:1',
      type: 'open',
    });
    await ledger.execute({
      accountId: 1,
      amount: 100,
      idempotencyKey: 'seed:1',
      type: 'credit',
    });

    const results = await Promise.allSettled([
      ledger.execute({
        accountId: 1,
        amount: 60,
        idempotencyKey: 'stake:7:1',
        type: 'debit',
      }),
      ledger.execute({
        accountId: 1,
        amount: 60,
        idempotencyKey: 'level-up:9:0',
        type: 'debit',
      }),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    expect(ledger.snapshot(1)?.amount).toBe(40);
  });

  it('leaves the snapshot unchanged when the same key is sent again', async () => {
    const ledger = new MemoryLedger();
    await ledger.execute({
      accountId: 1,
      idempotencyKey: 'open:1',
      type: 'open',
    });
    const credit: Command = {
      accountId: 1,
      amount: 25,
      idempotencyKey: 'login-grant:1:2026-11-29',
      type: 'credit',
    };

    await ledger.execute(credit);
    await ledger.execute(credit);

    expect(ledger.snapshot(1)).toEqual({ amount: 25, version: 2 });
    expect(ledger.eventsOf(1)).toHaveLength(2);
  });

  it('appends nothing when a credit arrives before the balance is opened', async () => {
    const ledger = new MemoryLedger();

    await expect(
      ledger.execute({
        accountId: 1,
        amount: 100,
        idempotencyKey: 'login-grant:1:2026-11-29',
        type: 'credit',
      }),
    ).rejects.toThrow('No balance for account 1');
    expect(ledger.snapshot(1)).toBeNull();
    expect(ledger.eventsOf(1)).toHaveLength(0);
  });

  it('rebuilds the snapshot from the stream', async () => {
    const ledger = new MemoryLedger();
    for (const command of seedCommands(1, 100)) {
      await ledger.execute(command);
    }
    await ledger.execute({
      accountId: 1,
      amount: 60,
      idempotencyKey: 'stake:7:1',
      type: 'debit',
    });

    expect(fold(ledger.eventsOf(1))).toEqual(ledger.snapshot(1));
    expect(ledger.snapshot(1)).toEqual({ amount: 40, version: 3 });
  });
});
