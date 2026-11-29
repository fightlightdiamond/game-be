import { feeFor, levelUpKey, levelUpRefundKey } from './rules';

export type LevelSagaState =
  | 'Compensated'
  | 'Completed'
  | 'Debited'
  | 'Started';

export type LevelSaga = {
  accountId: number;
  currentLevel: number;
  fee: number;
  ownedHeroId: number;
  state: LevelSagaState;
};

export type LevelWrite = {
  factPresent: boolean;
  outcome: 'accepted' | 'refused';
};

export type OwnedLevel = {
  accountId: number;
  level: number;
};

export interface LevelSagaPorts {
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
  insertStarted(row: Omit<LevelSaga, 'state'>): Promise<'exists' | 'inserted'>;
  mark(
    ownedHeroId: number,
    currentLevel: number,
    state: LevelSagaState,
  ): Promise<void>;
  readHero(ownedHeroId: number): Promise<OwnedLevel | null>;
  readSaga(
    ownedHeroId: number,
    currentLevel: number,
  ): Promise<LevelSaga | null>;
  writeLevel(ownedHeroId: number, currentLevel: number): Promise<LevelWrite>;
}

export class OwnedHeroMissing extends Error {
  constructor() {
    super('Owned hero not found');
  }
}

export class OwnedHeroForbidden extends Error {
  constructor() {
    super('Forbidden');
  }
}

export class LevelWriteRefused extends Error {
  constructor() {
    super('The level was not raised');
  }
}

export function afterLevelWrite(write: LevelWrite): {
  refund: boolean;
  state: 'Compensated' | 'Completed';
} {
  if (write.factPresent) {
    return { refund: false, state: 'Completed' };
  }
  if (write.outcome === 'accepted') {
    return { refund: false, state: 'Completed' };
  }
  return { refund: true, state: 'Compensated' };
}

export async function resumeLevelUp(
  ports: LevelSagaPorts,
  row: LevelSaga,
): Promise<void> {
  if (row.state === 'Completed' || row.state === 'Compensated') {
    return;
  }
  await ports.debit(
    row.accountId,
    row.fee,
    levelUpKey(row.ownedHeroId, row.currentLevel),
  );
  await ports.mark(row.ownedHeroId, row.currentLevel, 'Debited');
  const write = await ports.writeLevel(row.ownedHeroId, row.currentLevel);
  const next = afterLevelWrite(write);
  if (next.refund) {
    await ports.credit(
      row.accountId,
      row.fee,
      levelUpRefundKey(row.ownedHeroId, row.currentLevel),
    );
  }
  await ports.mark(row.ownedHeroId, row.currentLevel, next.state);
}

export async function runLevelUp(
  ports: LevelSagaPorts,
  ownedHeroId: number,
  accountId: number,
): Promise<void> {
  const hero = await ports.readHero(ownedHeroId);
  if (!hero) {
    throw new OwnedHeroMissing();
  }
  if (hero.accountId !== accountId) {
    throw new OwnedHeroForbidden();
  }
  const row = {
    accountId,
    currentLevel: hero.level,
    fee: feeFor(hero.level),
    ownedHeroId,
  };
  const inserted = await ports.insertStarted(row);
  if (inserted === 'exists') {
    return;
  }
  await resumeLevelUp(ports, { ...row, state: 'Started' });
  const saga = await ports.readSaga(ownedHeroId, row.currentLevel);
  if (saga.state === 'Compensated') {
    throw new LevelWriteRefused();
  }
}
