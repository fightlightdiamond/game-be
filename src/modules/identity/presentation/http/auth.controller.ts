import {
  Body,
  Controller,
  Get,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AccountClient } from '../../../account-client/account-client';
import { JwtGuard } from '../../infrastructure/auth/jwt.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountClient,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Post('sign-up')
  @ApiCreatedResponse({ description: 'User registered successfully.' })
  async register(@Body() body: { email: string; password: string }) {
    return this.accounts.register(body.email, body.password);
  }

  @Post('sign-in')
  @ApiOperation({ summary: 'Login' })
  @ApiResponse({ status: 200, description: 'Login successfully.' })
  async login(@Body() body: { email: string; password: string }) {
    const account = await this.accounts.signIn(body.email, body.password);
    const token = await this.jwtService.signAsync(
      {
        user: {
          id: account.id,
          email: account.email,
          role: account.role,
        },
      },
      { secret: this.config.get<string>('JWT_SECRET') },
    );
    return { token };
  }

  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profile' })
  @ApiResponse({ status: 200, description: 'Profile successfully.' })
  @Get('profile')
  async getProfile(@Request() req) {
    return this.accounts.profile(req.user.id);
  }
}
