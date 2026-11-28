export const HOUSE_MATCH_QUERY = Symbol('HOUSE_MATCH_QUERY');

export type CatalogHeroName = {
  id: number;
  name: string;
};

export interface HouseMatchQuery {
  findStatistics(
    heroes: CatalogHeroName[],
    heroId?: number,
  ): Promise<Array<Record<string, unknown>>>;
}
