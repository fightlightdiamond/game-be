import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
} from '@nestjs/common';

import type { PublishedHero } from '@bet-herox/contracts';

import { HeroRepository } from './hero.repository';
import { publishHero } from './publish-hero';

@Controller('published-heroes')
export class PublishedHeroController {
  constructor(private readonly heroes: HeroRepository) {}

  @Get()
  async list(): Promise<PublishedHero[]> {
    const heroes = await this.heroes.list();
    return heroes.map((hero) => publishHero(hero));
  }

  @Get('pair')
  async pair(): Promise<[PublishedHero, PublishedHero]> {
    const [left, right] = await this.heroes.getPair();
    return [publishHero(left), publishHero(right)];
  }

  @Get(':id')
  async one(@Param('id', ParseIntPipe) id: number): Promise<PublishedHero> {
    const hero = await this.heroes.findById(id);
    if (!hero) {
      throw new NotFoundException();
    }
    return publishHero(hero);
  }
}
