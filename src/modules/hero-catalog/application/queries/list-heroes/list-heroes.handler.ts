import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { HERO_READ, HeroRead, HeroReadStore } from '../../hero-read';
import { ListHeroesQuery } from './list-heroes.query';

@QueryHandler(ListHeroesQuery)
export class ListHeroesHandler
  implements IQueryHandler<ListHeroesQuery, HeroRead[]>
{
  constructor(
    @Inject(HERO_READ)
    private readonly heroes: HeroReadStore,
  ) {}

  async execute(): Promise<HeroRead[]> {
    return this.heroes.listReads();
  }
}
