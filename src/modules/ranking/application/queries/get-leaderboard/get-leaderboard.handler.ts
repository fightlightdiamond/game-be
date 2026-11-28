import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  LEADERBOARD_QUERY,
  LeaderboardQuery,
} from '../../../domain/leaderboard.query';
import { GetLeaderboardQuery } from './get-leaderboard.query';

@QueryHandler(GetLeaderboardQuery)
export class GetLeaderboardHandler
  implements IQueryHandler<GetLeaderboardQuery>
{
  constructor(
    @Inject(LEADERBOARD_QUERY)
    private readonly leaderboard: LeaderboardQuery,
  ) {}

  async execute(query: GetLeaderboardQuery) {
    return this.leaderboard.find({
      page: query.page,
      limit: query.limit,
    });
  }
}
