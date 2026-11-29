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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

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
  async getMyHero(@Request() req) {
    return this.roster.hero(req.user.id);
  }

  @Post('claim')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @UsePipes(new ValidationPipe())
  async claim(@Body() dto: ClaimOwnedHeroDto, @Request() req) {
    return this.roster.claim(req.user.id, dto.heroId);
  }

  @Post('level-up/:id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  async levelUp(@Param('id') id: number, @Request() req) {
    return this.roster.levelUp(Number(id), req.user.id);
  }

  @Post('allocate/:id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @UsePipes(new ValidationPipe())
  async allocatePoints(
    @Param('id') id: number,
    @Body() dto: AllocatePointsDto,
    @Request() req,
  ) {
    return this.roster.allocate(Number(id), req.user.id, dto);
  }
}
