import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { CatalogClient } from './catalog-client';

@ApiTags('heroes')
@Controller('heroes')
export class HeroController {
  constructor(private readonly catalog: CatalogClient) {}

  @Get('')
  @ApiOperation({ summary: 'List all heroes' })
  @ApiResponse({ status: 200, description: 'List heroes successfully.' })
  async list(): Promise<unknown> {
    return this.catalog.heroReads();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get hero by id' })
  @ApiResponse({ status: 200, description: 'Get hero successfully.' })
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<unknown> {
    return this.catalog.heroRead(id);
  }
}
