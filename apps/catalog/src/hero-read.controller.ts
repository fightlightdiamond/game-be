import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';

import { HeroRead } from './hero-read';
import { HeroRepository } from './hero.repository';

@Controller('heroes')
export class HeroReadController {
  constructor(private readonly heroes: HeroRepository) {}

  @Get()
  async list(): Promise<HeroRead[]> {
    return this.heroes.listReads();
  }

  @Get(':id')
  async one(@Param('id', ParseIntPipe) id: number): Promise<HeroRead | null> {
    return this.heroes.findReadById(id);
  }
}
