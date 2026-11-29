export type NamedHero = {
  id: number;
  name: string;
};

export type OpenedMatch = {
  fighters: NamedHero[];
  loserId: number;
  winnerId: number;
};

export function assembleStatistics(
  heroes: NamedHero[],
  wins: Map<number, number>,
  losses: Map<number, number>,
  heroId?: number,
): Array<Record<string, unknown>> {
  const rows =
    heroId === undefined ? heroes : heroes.filter((hero) => hero.id !== heroId);
  return rows.map((hero) => {
    const win = wins.has(hero.id) ? wins.get(hero.id) : null;
    const lose = losses.has(hero.id) ? losses.get(hero.id) : null;
    const percent =
      win === null || lose === null || lose === 0 ? null : win / lose;
    const total = win === null || lose === null ? null : win + lose;
    if (heroId === undefined) {
      return { id: hero.id, lose, name: hero.name, percent, total, win };
    }
    return {
      id: hero.id,
      lose_num: lose,
      name: hero.name,
      percent,
      total,
      win_num: win,
    };
  });
}

/** Counts fighters frozen on `BettingOpened`. It does not read the catalog. */
export function statisticsFromOpened(
  matches: OpenedMatch[],
  heroId?: number,
): Array<Record<string, unknown>> {
  const heroes: NamedHero[] = [];
  const seen = new Set<number>();
  for (const match of matches) {
    for (const fighter of match.fighters) {
      if (seen.has(fighter.id)) {
        continue;
      }
      seen.add(fighter.id);
      heroes.push({ id: fighter.id, name: fighter.name });
    }
  }
  const wins =
    heroId === undefined
      ? count(matches, 'winnerId')
      : count(matches, 'loserId', { column: 'winnerId', id: heroId });
  const losses =
    heroId === undefined
      ? count(matches, 'loserId')
      : count(matches, 'winnerId', { column: 'loserId', id: heroId });
  return assembleStatistics(heroes, wins, losses, heroId);
}

function count(
  matches: OpenedMatch[],
  grouped: 'loserId' | 'winnerId',
  filter?: { column: 'loserId' | 'winnerId'; id: number },
): Map<number, number> {
  const totals = new Map<number, number>();
  for (const match of matches) {
    if (filter && match[filter.column] !== filter.id) {
      continue;
    }
    const heroId = match[grouped];
    totals.set(heroId, (totals.get(heroId) ?? 0) + 1);
  }
  return totals;
}
