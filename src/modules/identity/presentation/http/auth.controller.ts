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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { AccountView, TokenResponse } from '../../../../swagger/public';
import { AccountClient } from '../../../account-client/account-client';
import { JwtGuard } from '../../infrastructure/auth/jwt.guard';
import { AuthRateLimitGuard } from './auth-rate-limit.guard';
import { CredentialsDto } from './dto/credentials.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountClient,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Post('sign-up')
  @UseGuards(AuthRateLimitGuard)
  @ApiOperation({
    summary: 'Register an account',
    description:
      'The password hash is omitted from the account view. email must be an email address and password must be at least 8 characters.',
  })
  @ApiCreatedResponse({ type: AccountView })
  @ApiResponse({
    status: 422,
    description: 'email or password failed validation.',
  })
  @ApiResponse({ status: 429, description: '{ error: "rate" }' })
  async register(@Body() body: CredentialsDto) {
    return this.accounts.register(body.email, body.password);
  }

  @Post('sign-in')
  @UseGuards(AuthRateLimitGuard)
  @ApiOperation({
    summary: 'Sign in and receive a JWT',
    description:
      'HTTP 201. A missing account is 404. A wrong password is 401. The token payload is { user: { id, email, role } }.',
  })
  @ApiCreatedResponse({ type: TokenResponse })
  @ApiUnauthorizedResponse({ description: 'Password incorrect.' })
  @ApiNotFoundResponse({ description: 'No account for that email.' })
  @ApiResponse({
    status: 422,
    description: 'email or password failed validation.',
  })
  @ApiResponse({ status: 429, description: '{ error: "rate" }' })
  async login(@Body() body: CredentialsDto) {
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
  @ApiOperation({
    summary: 'Signed-in account',
    description: 'The password hash is omitted.',
  })
  @ApiOkResponse({ type: AccountView })
  @ApiUnauthorizedResponse()
  @Get('profile')
  async getProfile(@Request() req) {
    return this.accounts.profile(req.user.id);
  }
}
