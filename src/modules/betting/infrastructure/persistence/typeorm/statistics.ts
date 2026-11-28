export type NamedHero = {
  id: number;
  name: string;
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
      return {
        id: hero.id,
        name: hero.name,
        win,
        lose,
        percent,
        total,
      };
    }
    return {
      id: hero.id,
      name: hero.name,
      win_num: win,
      lose_num: lose,
      percent,
      total,
    };
  });
}
