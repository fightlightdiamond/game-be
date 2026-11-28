import { HeroStats } from './domain/hero-stats';

/** Catalog text returned by HTTP. It is not part of PublishedHero. */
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
