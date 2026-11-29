export type EventType = 'BalanceOpened' | 'Credited' | 'Debited';

export type StoredEvent = {
  accountId: number;
  amount: number;
  idempotencyKey: string;
  type: EventType;
  version: number;
};

export type Snapshot = {
  amount: number;
  version: number;
};

export type Command =
  | {
      accountId: number;
      amount: number;
      idempotencyKey: string;
      type: 'credit' | 'debit';
    }
  | {
      accountId: number;
      idempotencyKey: string;
      type: 'open';
    };

export type Refusal = 'insufficient' | 'missing';

export type Decision =
  | { event: StoredEvent; kind: 'append'; snapshot: Snapshot }
  | { kind: 'refuse'; reason: Refusal }
  | { kind: 'unchanged' };

export function decide(
  snapshot: Snapshot | null,
  keyExists: boolean,
  command: Command,
): Decision {
  if (keyExists) {
    return { kind: 'unchanged' };
  }
  if (command.type === 'open') {
    if (snapshot) {
      return { kind: 'unchanged' };
    }
    return {
      kind: 'append',
      event: {
        accountId: command.accountId,
        amount: 0,
        idempotencyKey: command.idempotencyKey,
        type: 'BalanceOpened',
        version: 1,
      },
      snapshot: { amount: 0, version: 1 },
    };
  }
  if (!snapshot) {
    return {
      kind: 'refuse',
      reason: command.type === 'debit' ? 'insufficient' : 'missing',
    };
  }
  if (command.type === 'debit' && snapshot.amount < command.amount) {
    return { kind: 'refuse', reason: 'insufficient' };
  }
  const version = snapshot.version + 1;
  return {
    kind: 'append',
    event: {
      accountId: command.accountId,
      amount: command.amount,
      idempotencyKey: command.idempotencyKey,
      type: command.type === 'debit' ? 'Debited' : 'Credited',
      version,
    },
    snapshot: {
      amount:
        command.type === 'debit'
          ? snapshot.amount - command.amount
          : snapshot.amount + command.amount,
      version,
    },
  };
}

/** Rebuilds the snapshot from the stream. The command path does not call this. */
export function fold(events: StoredEvent[]): Snapshot | null {
  const ordered = [...events].sort(
    (left, right) => left.version - right.version,
  );
  let snapshot: Snapshot | null = null;
  for (const event of ordered) {
    if (!snapshot) {
      snapshot = { amount: event.amount, version: event.version };
      continue;
    }
    snapshot = {
      amount:
        event.type === 'Debited'
          ? snapshot.amount - event.amount
          : snapshot.amount + event.amount,
      version: event.version,
    };
  }
  return snapshot;
}

export function refusalMessage(
  reason: Refusal,
  accountId: number,
  amount: number,
): string {
  if (reason === 'missing') {
    return `No balance for account ${accountId}`;
  }
  return `Insufficient balance for account ${accountId}: ${amount}`;
}

export function seedCommands(
  accountId: number,
  amount: number,
): [Command, Command] {
  return [
    {
      accountId,
      idempotencyKey: `open:${accountId}`,
      type: 'open',
    },
    {
      accountId,
      amount,
      idempotencyKey: `seed:${accountId}`,
      type: 'credit',
    },
  ];
}
