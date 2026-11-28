import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import {
  HOUSE_MATCH_QUERY,
  HouseMatchQuery,
} from '../../../domain/house-match.query';
import { GetHouseMatchHistoryQuery } from './get-house-match-history.query';

@QueryHandler(GetHouseMatchHistoryQuery)
export class GetHouseMatchHistoryHandler
  implements
    IQueryHandler<GetHouseMatchHistoryQuery, Array<Record<string, unknown>>>
{
  constructor(
    @Inject(HOUSE_MATCH_QUERY)
    private readonly matches: HouseMatchQuery,
  ) {}

  async execute(): Promise<Array<Record<string, unknown>>> {
    return this.matches.findStatistics();
  }
}
