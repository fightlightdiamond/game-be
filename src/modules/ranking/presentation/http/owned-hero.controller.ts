import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { OwnedHeroView, SecondHeroError } from '../../../../swagger/public';
import { JwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { RosterClient } from '../../../roster-client/roster-client';
import { AllocatePointsDto } from './dtos/allocate-points.dto';
import { ClaimOwnedHeroDto } from './dtos/claim-owned-hero.dto';

@ApiTags('user-heroes')
@Controller('user-heroes')
export class OwnedHeroController {
  constructor(private readonly roster: RosterClient) {}

  @Get('me')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Owned hero of the signed-in account',
    description: 'Null when the account has not claimed a hero.',
  })
  @ApiOkResponse({ type: OwnedHeroView })
  @ApiUnauthorizedResponse()
  async getMyHero(@Request() req) {
    return this.roster.hero(req.user.id);
  }

  @Post('claim')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Claim the one owned hero' })
  @ApiCreatedResponse({ type: OwnedHeroView })
  @ApiConflictResponse({ type: SecondHeroError })
  @ApiResponse({ status: 422, description: 'heroId failed validation.' })
  @ApiUnauthorizedResponse()
  @UsePipes(new ValidationPipe())
  async claim(@Body() dto: ClaimOwnedHeroDto, @Request() req) {
    return this.roster.claim(req.user.id, dto.heroId);
  }

  @Post('level-up/:id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Pay the level-up fee and raise the level',
    description:
      'No body. :id is the owned-hero id. An insufficient ledger balance is HTTP 409. A missing balance is HTTP 404.',
  })
  @ApiParam({ name: 'id', description: 'Owned-hero id.' })
  @ApiCreatedResponse({ type: OwnedHeroView })
  @ApiConflictResponse({ description: 'The ledger said insufficient.' })
  @ApiResponse({ status: 404, description: 'The ledger said missing.' })
  @ApiUnauthorizedResponse()
  async levelUp(@Param('id') id: number, @Request() req) {
    return this.roster.levelUp(Number(id), req.user.id);
  }

  @Post('allocate/:id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Set the point split',
    description: 'A split past the level cap is HTTP 409.',
  })
  @ApiParam({ name: 'id', description: 'Owned-hero id.' })
  @ApiCreatedResponse({ type: OwnedHeroView })
  @ApiConflictResponse({
    description: 'The point split is past the level cap.',
  })
  @ApiResponse({ status: 422, description: 'A point field failed validation.' })
  @ApiUnauthorizedResponse()
  @UsePipes(new ValidationPipe())
  async allocatePoints(
    @Param('id') id: number,
    @Body() dto: AllocatePointsDto,
    @Request() req,
  ) {
    return this.roster.allocate(Number(id), req.user.id, dto);
  }
}
