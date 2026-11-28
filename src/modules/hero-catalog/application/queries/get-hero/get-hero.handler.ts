import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { HERO_READ, HeroRead, HeroReadStore } from '../../hero-read';
import { GetHeroQuery } from './get-hero.query';

@QueryHandler(GetHeroQuery)
export class GetHeroHandler
  implements IQueryHandler<GetHeroQuery, HeroRead | null>
{
  constructor(
    @Inject(HERO_READ)
    private readonly heroes: HeroReadStore,
  ) {}

  async execute(query: GetHeroQuery): Promise<HeroRead | null> {
    return this.heroes.findReadById(query.heroId);
  }
}
