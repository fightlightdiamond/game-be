import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';

import {
  Accounts,
  InvalidCredentials,
  InvalidEmail,
  PasswordIncorrect,
} from './accounts';

@Controller()
export class AccountController {
  constructor(private readonly accounts: Accounts) {}

  @Post('register')
  @HttpCode(HttpStatus.OK)
  async register(
    @Body() body: { email: string; password: string },
  ): Promise<Record<string, unknown>> {
    this.requireCredentials(body);
    try {
      return await this.accounts.register(body.email, body.password);
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body() body: { email: string; password: string },
  ): Promise<{ email: string; id: number; role: string }> {
    this.requireCredentials(body);
    try {
      return await this.accounts.signIn(body.email, body.password);
    } catch (error) {
      this.rethrow(error);
    }
  }

  @Get('accounts/:id')
  async profile(
    @Param('id') id: string,
  ): Promise<Record<string, unknown> | null> {
    const accountId = Number(id);
    if (!Number.isInteger(accountId) || accountId <= 0) {
      throw new HttpException('id is required', HttpStatus.BAD_REQUEST);
    }
    return this.accounts.profile(accountId);
  }

  private requireCredentials(body: {
    email?: string;
    password?: string;
  }): void {
    if (typeof body?.email !== 'string' || typeof body?.password !== 'string') {
      throw new HttpException(
        'email and password are required',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private rethrow(error: unknown): never {
    if (error instanceof InvalidCredentials) {
      throw new HttpException(error.message, HttpStatus.NOT_FOUND);
    }
    if (error instanceof PasswordIncorrect) {
      throw new HttpException(error.message, HttpStatus.UNAUTHORIZED);
    }
    if (error instanceof InvalidEmail) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    throw error;
  }
}
