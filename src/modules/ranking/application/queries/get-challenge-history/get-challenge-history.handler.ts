import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CHALLENGE_REPOSITORY,
  ChallengeRepository,
} from '../../../domain/repositories/challenge.repository';
import {
  OWNED_HERO_REPOSITORY,
  OwnedHeroRepository,
} from '../../../domain/repositories/owned-hero.repository';
import { GetChallengeHistoryQuery } from './get-challenge-history.query';

@QueryHandler(GetChallengeHistoryQuery)
export class GetChallengeHistoryHandler
  implements IQueryHandler<GetChallengeHistoryQuery>
{
  constructor(
    @Inject(CHALLENGE_REPOSITORY)
    private readonly challenges: ChallengeRepository,
    @Inject(OWNED_HERO_REPOSITORY)
    private readonly ownedHeroes: OwnedHeroRepository,
  ) {}

  async execute(query: GetChallengeHistoryQuery) {
    const owned = await this.ownedHeroes.findByAccountId(query.accountId);
    if (!owned) {
      return [];
    }
    return this.challenges.findByOwnedHeroId(owned.id);
  }
}
