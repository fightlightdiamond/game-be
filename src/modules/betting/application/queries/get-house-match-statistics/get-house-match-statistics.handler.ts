import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { CatalogClient } from '../../../../catalog-client/catalog-client';
import {
  HOUSE_MATCH_QUERY,
  HouseMatchQuery,
} from '../../../domain/house-match.query';
import { GetHouseMatchStatisticsQuery } from './get-house-match-statistics.query';

@QueryHandler(GetHouseMatchStatisticsQuery)
export class GetHouseMatchStatisticsHandler
  implements
    IQueryHandler<GetHouseMatchStatisticsQuery, Array<Record<string, unknown>>>
{
  constructor(
    @Inject(HOUSE_MATCH_QUERY)
    private readonly matches: HouseMatchQuery,
    private readonly catalog: CatalogClient,
  ) {}

  async execute(
    query: GetHouseMatchStatisticsQuery,
  ): Promise<Array<Record<string, unknown>>> {
    const heroes = await this.catalog.publishedHeroes();
    return this.matches.findStatistics(heroes, query.heroId);
  }
}
