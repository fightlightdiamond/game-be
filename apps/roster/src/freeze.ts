import type { PublishedHero } from '@bet-herox/contracts';

import { Fighter } from './combat/fighter';

type OwnedStats = {
  atk: number;
  critRate: number;
  def: number;
  hp: number;
  spd: number;
};

export function freezeOwned(
  ownedId: number,
  owned: OwnedStats,
  hero: PublishedHero,
): Fighter {
  return new Fighter(
    ownedId,
    hero.name,
    owned.hp,
    owned.hp,
    owned.atk,
    owned.atk,
    owned.def,
    owned.def,
    owned.spd,
    owned.critRate,
    hero.critDmg,
    hero.dodge,
    hero.effectResistance,
    hero.intrinsicStatus,
  );
}
