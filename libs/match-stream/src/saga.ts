import { MatchSnapshot, stakeRefusal } from './stream';

export type SagaState = 'Compensated' | 'Completed' | 'Debited' | 'Started';

export type SagaRow = {
  accountId: number;
  amount: number;
  heroId: number;
  matchId: number;
  state: SagaState;
};

export type AppendResult = {
  factPresent: boolean;
  outcome: 'accepted' | 'refused';
};

export interface StakeSagaPorts {
  appendStake(row: SagaRow): Promise<AppendResult>;
  credit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void>;
  debit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void>;
  insertStarted(row: Omit<SagaRow, 'state'>): Promise<'exists' | 'inserted'>;
  mark(matchId: number, accountId: number, state: SagaState): Promise<void>;
  readMatch(matchId: number): Promise<MatchSnapshot | null>;
  readSaga(matchId: number, accountId: number): Promise<SagaRow | null>;
  begin?(): void;
  end?(error?: unknown): void;
}

export class MatchMissing extends Error {
  constructor(readonly matchId: number) {
    super(`House match ${matchId} not found`);
  }
}

export class StakeNotAllowed extends Error {
  constructor(message: string) {
    super(message);
  }
}

export function afterLocalAppend(append: AppendResult): {
  refund: boolean;
  state: 'Compensated' | 'Completed';
} {
  if (append.factPresent) {
    return { refund: false, state: 'Completed' };
  }
  if (append.outcome === 'accepted') {
    return { refund: false, state: 'Completed' };
  }
  return { refund: true, state: 'Compensated' };
}

export function debitKey(matchId: number, accountId: number): string {
  return `stake:${matchId}:${accountId}`;
}

export function refundKey(matchId: number, accountId: number): string {
  return `stake-refund:${matchId}:${accountId}`;
}

export async function resumeStake(
  ports: StakeSagaPorts,
  row: SagaRow,
): Promise<void> {
  if (row.state === 'Completed' || row.state === 'Compensated') {
    return;
  }
  await ports.debit(
    row.accountId,
    row.amount,
    debitKey(row.matchId, row.accountId),
  );
  await ports.mark(row.matchId, row.accountId, 'Debited');
  const append = await ports.appendStake(row);
  const next = afterLocalAppend(append);
  if (next.refund) {
    await ports.credit(
      row.accountId,
      row.amount,
      refundKey(row.matchId, row.accountId),
    );
  }
  await ports.mark(row.matchId, row.accountId, next.state);
}

export async function runPlaceStake(
  ports: StakeSagaPorts,
  input: Omit<SagaRow, 'state'>,
): Promise<Omit<SagaRow, 'state'>> {
  const snapshot = await ports.readMatch(input.matchId);
  if (!snapshot) {
    throw new MatchMissing(input.matchId);
  }
  const reason = stakeRefusal(snapshot, input);
  if (reason) {
    throw new StakeNotAllowed(reason);
  }
  ports.begin?.();
  try {
    const inserted = await ports.insertStarted(input);
    if (inserted === 'exists') {
      const existing = await ports.readSaga(input.matchId, input.accountId);
      ports.end?.();
      return {
        accountId: existing.accountId,
        amount: existing.amount,
        heroId: existing.heroId,
        matchId: existing.matchId,
      };
    }
    await resumeStake(ports, { ...input, state: 'Started' });
    const row = await ports.readSaga(input.matchId, input.accountId);
    if (row.state === 'Compensated') {
      throw new StakeNotAllowed('A stake is accepted only while Open');
    }
    ports.end?.();
    return {
      accountId: row.accountId,
      amount: row.amount,
      heroId: row.heroId,
      matchId: row.matchId,
    };
  } catch (error) {
    ports.end?.(error);
    throw error;
  }
}
