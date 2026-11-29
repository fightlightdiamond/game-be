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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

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
  @UsePipes(new ValidationPipe())
  async challenge(@Body() dto: ChallengeDto, @Request() req) {
    return this.roster.challenge(req.user.id, dto.competitor_id);
  }

  @Get('leaderboard')
  async getLeaderboard(@Query('page') page = 1, @Query('limit') limit = 20) {
    return this.roster.leaderboard(Number(page), Number(limit));
  }

  @Get('history')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  async getHistory(@Request() req) {
    return this.roster.history(req.user.id);
  }
}
