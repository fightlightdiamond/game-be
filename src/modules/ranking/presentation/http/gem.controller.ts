import {
  Body,
  Controller,
  Post,
  Request,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { GemLevelUpView } from '../../../../swagger/public';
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
  @ApiOperation({
    summary: 'Spend gems toward the next level of that type',
    description:
      'A gems refusal stays HTTP 500. gained is whether the next level was reached.',
  })
  @ApiCreatedResponse({ type: GemLevelUpView })
  @ApiResponse({ status: 409, description: 'Roster refused the gems.' })
  @ApiResponse({
    status: 422,
    description: 'type, level, or spent failed validation.',
  })
  @ApiUnauthorizedResponse()
  @UsePipes(new ValidationPipe())
  async levelUp(@Body() dto: LevelUpGemDto, @Request() req) {
    return this.roster.levelUpGem(req.user.id, dto.type, dto.level, dto.spent);
  }
}
