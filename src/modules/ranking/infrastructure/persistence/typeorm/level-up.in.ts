import { Ledger } from '../../../../ledger/domain/ledger';
import { OwnedHero } from '../../../domain/owned-hero';

export async function levelUpIn(
  ledger: Ledger,
  hero: OwnedHero,
  fee: number,
  saveHero: (hero: OwnedHero) => Promise<OwnedHero>,
): Promise<OwnedHero> {
  await ledger.debit(hero.accountId, fee, `level-up:${hero.id}:${hero.level}`);
  hero.levelUp();
  return saveHero(hero);
}
