import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import {
  CurrentTableView,
  PublicMatchView,
  StatisticRow,
} from '../../../../swagger/public';
import { OptionalJwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { HouseBettingClient } from '../../../house-betting-client/house-betting-client';
import { currentTable } from './current-table';

@ApiTags('matches')
@Controller('matches')
export class HouseMatchController {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  @Get('current')
  @UseGuards(OptionalJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'House table',
    description:
      'Authorization is optional. No header, or a valid JWT with no stake, sets myStake to null. A header that does not validate is 401 and does not read a stake. No match in play returns null. Winner and turns stay hidden while phase is Open.',
  })
  @ApiOkResponse({ type: CurrentTableView })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  @ApiUnauthorizedResponse({
    description: 'Authorization header is present and invalid.',
  })
  async getCurrent(@Request() req: { user?: { id?: number } | null }) {
    const match = await this.houseBetting.current();
    const accountId = req.user?.id;
    return currentTable(
      match,
      accountId == null ? null : Number(accountId),
      (id, matchId) => this.houseBetting.stake(id, matchId),
    );
  }

  @Get('history')
  @ApiOperation({ summary: 'Settled and in-play public matches' })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Accepted and ignored.',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Accepted and ignored.',
  })
  @ApiOkResponse({ type: PublicMatchView, isArray: true })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  async getHistory(@Query('page') page = 1, @Query('limit') limit = 20) {
    void page;
    void limit;
    return this.houseBetting.history();
  }

  @Get('statistics')
  @ApiOperation({
    summary: 'Win and loss counts from opened matches',
    description:
      'heroId is forwarded. orderBy is accepted and ignored. With heroId the count fields are win_num and lose_num. Without it they are win and lose.',
  })
  @ApiQuery({ name: 'heroId', required: false, type: Number })
  @ApiQuery({
    name: 'orderBy',
    required: false,
    type: String,
    description: 'Accepted and ignored.',
  })
  @ApiOkResponse({ type: StatisticRow, isArray: true })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  async getStatistics(@Query('heroId') heroId?: number) {
    return this.houseBetting.statistics(heroId ? +heroId : undefined);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Current match',
    description:
      'The id is ignored. The body is the current public match, or null when none is in play. myStake is not included.',
  })
  @ApiParam({ name: 'id', description: 'Ignored.' })
  @ApiOkResponse({ type: PublicMatchView })
  @ApiResponse({ status: 502, description: '{ error: "upstream" }' })
  async getById() {
    return this.houseBetting.current();
  }
}
