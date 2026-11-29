import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Request,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ChallengeView, OwnedHeroView } from '../../../../swagger/public';
import { JwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { RosterClient } from '../../../roster-client/roster-client';
import { ChallengeDto } from './dtos/challenge.dto';

@ApiTags('elo-matches')
@Controller('elo-matches')
export class ChallengeController {
  constructor(private readonly roster: RosterClient) {}

  @Post('challenge')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Challenge another owned hero' })
  @ApiCreatedResponse({
    type: ChallengeView,
    description: 'Includes accountId.',
  })
  @ApiResponse({ status: 422, description: 'competitor_id failed validation.' })
  @ApiUnauthorizedResponse()
  @UsePipes(new ValidationPipe())
  async challenge(@Body() dto: ChallengeDto, @Request() req) {
    return this.roster.challenge(req.user.id, dto.competitor_id);
  }

  @Get('leaderboard')
  @ApiOperation({ summary: 'Owned heroes ordered by Elo' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiOkResponse({ type: OwnedHeroView, isArray: true })
  async getLeaderboard(@Query('page') page = 1, @Query('limit') limit = 20) {
    return this.roster.leaderboard(Number(page), Number(limit));
  }

  @Get('history')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Challenges of the signed-in account',
    description: 'An account with no owned hero gets an empty list.',
  })
  @ApiOkResponse({ type: ChallengeView, isArray: true })
  @ApiUnauthorizedResponse()
  async getHistory(@Request() req) {
    return this.roster.history(req.user.id);
  }
}
