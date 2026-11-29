import {
  Body,
  Controller,
  Post,
  Request,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { JwtGuard } from '../../../identity/infrastructure/auth/jwt.guard';
import { RosterClient } from '../../../roster-client/roster-client';
import { LevelUpGemDto } from './dtos/level-up-gem.dto';

@ApiTags('gems')
@Controller('gems')
export class GemController {
  constructor(private readonly roster: RosterClient) {}

  @Post('level-up')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @UsePipes(new ValidationPipe())
  async levelUp(@Body() dto: LevelUpGemDto, @Request() req) {
    return this.roster.levelUpGem(req.user.id, dto.type, dto.level, dto.spent);
  }
}
