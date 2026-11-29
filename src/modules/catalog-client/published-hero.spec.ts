import type { PublishedHero as LocalHero } from './published-hero';
import type { PublishedHero as ContractHero } from '@bet-herox/contracts';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B
  ? 1
  : 2
  ? true
  : false;

describe('PublishedHero', () => {
  it('matches the shared contract', () => {
    const same: Equal<ContractHero, LocalHero> = true;
    expect(same).toBe(true);
  });
});
