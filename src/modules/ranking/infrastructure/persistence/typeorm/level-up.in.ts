import { debitBalance } from '../../../../ledger/infrastructure/typeorm-ledger';
import { OwnedHero } from '../../../domain/owned-hero';

export type Sql = (sql: string, params?: unknown[]) => Promise<unknown>;

export async function levelUpIn(
  sql: Sql,
  hero: OwnedHero,
  fee: number,
  saveHero: (hero: OwnedHero) => Promise<OwnedHero>,
): Promise<OwnedHero> {
  await debitBalance(sql, hero.accountId, fee);
  hero.levelUp();
  return saveHero(hero);
}
