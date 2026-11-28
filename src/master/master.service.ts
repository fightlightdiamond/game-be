import { Injectable } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CatalogClient } from '../modules/catalog-client/catalog-client';

@Injectable()
export class MasterService {
  constructor(private readonly catalog: CatalogClient) {}

  @ApiOperation({ summary: 'master data' })
  @ApiResponse({ status: 200, description: 'get master data successfully.' })
  async master() {
    const heroes = await this.catalog.publishedHeroes();
    return {
      heroes: heroes.map((hero) => ({ id: hero.id, name: hero.name })),
    };
  }
}
