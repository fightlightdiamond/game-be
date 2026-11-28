export const HOUSE_MATCH_QUERY = Symbol('HOUSE_MATCH_QUERY');

export interface HouseMatchQuery {
  findStatistics(heroId?: number): Promise<Array<Record<string, unknown>>>;
}
