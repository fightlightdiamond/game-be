import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { PublishedHeroView } from '../../swagger/public';
import { CatalogClient } from './catalog-client';

@ApiTags('heroes')
@Controller('heroes')
export class HeroController {
  constructor(private readonly catalog: CatalogClient) {}

  @Get('')
  @ApiOperation({ summary: 'Catalog heroes' })
  @ApiOkResponse({ type: PublishedHeroView, isArray: true })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  async list(): Promise<unknown> {
    return this.catalog.heroReads();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One catalog hero' })
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ type: PublishedHeroView })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<unknown> {
    return this.catalog.heroRead(id);
  }
}
