import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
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
  ) {}

  async execute(
    query: GetHouseMatchStatisticsQuery,
  ): Promise<Array<Record<string, unknown>>> {
    return this.matches.findStatistics(query.heroId);
  }
}
