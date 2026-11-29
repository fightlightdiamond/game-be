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
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { JwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { HouseBettingClient } from '../../../house-betting-client/house-betting-client';
import { PlaceStakeDto } from './dto/place-stake.dto';

@ApiTags('bets')
@Controller('bets')
export class StakeController {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @Post()
  @ApiOperation({ summary: 'Place a bet' })
  @ApiResponse({ status: 201, description: 'Bet placed successfully.' })
  @UsePipes(new ValidationPipe())
  async placeStake(@Request() req, @Body() body: PlaceStakeDto) {
    const accountId: number = req.user.id;
    return this.houseBetting.placeStake(
      accountId,
      body.match_id,
      body.hero_id,
      body.amount,
    );
  }

  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @Get()
  @ApiOperation({ summary: 'Get bet by user and match' })
  @ApiResponse({ status: 200, description: 'Bet retrieved successfully.' })
  async getStake(@Request() req, @Query('matchId') matchId: number) {
    const accountId: number = req.user.id;
    return this.houseBetting.stake(accountId, +matchId);
  }
}
