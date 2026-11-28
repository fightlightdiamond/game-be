import { HeroStats } from '../domain/value-objects/hero-stats.vo';

/** Catalog text returned by HTTP. It is not part of the domain Hero. */
export type HeroRead = {
  id: number;
  name: string;
  element: string;
  position: string;
  story: string;
  guide: string;
  skill: string | null;
  stats: HeroStats;
};

export const HERO_READ = Symbol('HERO_READ');

export interface HeroReadStore {
  findReadById(id: number): Promise<HeroRead | null>;
  listReads(): Promise<HeroRead[]>;
}
