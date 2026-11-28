import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { CatalogClient } from '../../../../catalog-client/catalog-client';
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
    private readonly catalog: CatalogClient,
  ) {}

  async execute(): Promise<Array<Record<string, unknown>>> {
    const heroes = await this.catalog.publishedHeroes();
    return this.matches.findStatistics(heroes);
  }
}
