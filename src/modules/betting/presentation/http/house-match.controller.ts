import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { HouseBettingClient } from '../../../house-betting-client/house-betting-client';

@ApiTags('matches')
@Controller('matches')
export class HouseMatchController {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  @Get('current')
  @ApiOperation({ summary: 'Get current match' })
  @ApiResponse({
    status: 200,
    description: 'Current match retrieved successfully.',
  })
  async getCurrent() {
    return this.houseBetting.current();
  }

  @Get('history')
  @ApiOperation({ summary: 'Get match history' })
  @ApiResponse({
    status: 200,
    description: 'Match history retrieved successfully.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getHistory(@Query('page') page = 1, @Query('limit') limit = 20) {
    void page;
    void limit;
    return this.houseBetting.history();
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Get match statistics' })
  @ApiResponse({
    status: 200,
    description: 'Match statistics retrieved successfully.',
  })
  @ApiQuery({ name: 'heroId', required: false, type: Number })
  @ApiQuery({ name: 'orderBy', required: false, type: String })
  async getStatistics(@Query('heroId') heroId?: number) {
    return this.houseBetting.statistics(heroId ? +heroId : undefined);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get match by ID' })
  @ApiResponse({ status: 200, description: 'Match retrieved successfully.' })
  @ApiParam({ name: 'id', description: 'Match ID' })
  async getById() {
    return this.houseBetting.current();
  }
}
