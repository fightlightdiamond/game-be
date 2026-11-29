import type { PublishedHero } from '@bet-herox/contracts';

import { Hero } from './domain/hero';

export function publishHero(hero: Hero): PublishedHero {
  return {
    id: hero.id,
    name: hero.name,
    element: hero.element,
    position: hero.position,
    hp: hero.stats.hp,
    atk: hero.stats.atk,
    def: hero.stats.def,
    spd: hero.stats.spd,
    critRate: hero.stats.critRate,
    critDmg: hero.stats.critDmg,
    dodge: hero.stats.dodge,
    effectResistance: hero.stats.effectResistance,
    intrinsicStatus: hero.stats.intrinsicStatus,
  };
}
