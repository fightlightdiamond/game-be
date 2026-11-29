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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import {
  PlacedStakeView,
  StakeView,
  TraceError,
} from '../../../../swagger/public';
import { JwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { HouseBettingClient } from '../../../house-betting-client/house-betting-client';
import { PlaceStakeDto } from './dto/place-stake.dto';
import { StakeRateLimitGuard } from './stake-rate-limit.guard';

@ApiTags('bets')
@Controller('bets')
export class StakeController {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  @UseGuards(JwtGuard, StakeRateLimitGuard)
  @ApiBearerAuth()
  @Post()
  @ApiOperation({
    summary: 'Place a stake',
    description:
      'The account id comes from the JWT. Amount is an integer. A missing x-trace-id is created here. The deadline is 2 seconds.',
  })
  @ApiHeader({ name: 'x-trace-id', required: false })
  @ApiCreatedResponse({ type: PlacedStakeView })
  @ApiConflictResponse({
    type: TraceError,
    description: 'refused, a second stake, or insufficient.',
  })
  @ApiNotFoundResponse({
    type: TraceError,
    description: 'The ledger has no balance for this account.',
  })
  @ApiServiceUnavailableResponse({
    type: TraceError,
    description: 'busy or shed.',
  })
  @ApiResponse({
    status: 504,
    type: TraceError,
    description: 'Deadline exceeded. error is deadline.',
  })
  @ApiUnauthorizedResponse()
  @ApiResponse({
    status: 422,
    description: 'match_id, hero_id, or amount failed validation.',
  })
  @ApiResponse({ status: 429, description: '{ error: "rate" }' })
  @UsePipes(new ValidationPipe())
  async placeStake(@Request() req, @Body() body: PlaceStakeDto) {
    const accountId: number = req.user.id;
    const rawTraceId = req.headers?.['x-trace-id'];
    const traceId =
      typeof rawTraceId === 'string' && rawTraceId.trim().length > 0
        ? rawTraceId.trim()
        : undefined;
    return this.houseBetting.placeStake(
      accountId,
      body.match_id,
      body.hero_id,
      body.amount,
      traceId,
    );
  }

  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @Get()
  @ApiOperation({
    summary: 'This account’s stake on a match',
    description:
      'Null when the account has no stake. matchId is the public match id.',
  })
  @ApiQuery({ name: 'matchId', type: Number })
  @ApiOkResponse({ type: StakeView })
  @ApiUnauthorizedResponse()
  async getStake(@Request() req, @Query('matchId') matchId: number) {
    const accountId: number = req.user.id;
    return this.houseBetting.stake(accountId, +matchId);
  }
}
