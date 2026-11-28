import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { STAKE_QUERY, StakeQuery } from '../../../domain/stake.query';
import { Stake } from '../../../domain/stake';
import { GetStakeQuery } from './get-stake.query';

@QueryHandler(GetStakeQuery)
export class GetStakeHandler
  implements IQueryHandler<GetStakeQuery, Stake | null>
{
  constructor(
    @Inject(STAKE_QUERY)
    private readonly stakes: StakeQuery,
  ) {}

  async execute(query: GetStakeQuery): Promise<Stake | null> {
    return this.stakes.findByAccountAndMatch(query.accountId, query.matchId);
  }
}
