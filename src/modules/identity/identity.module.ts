import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { AccountClient } from '../account-client/account-client';
import { JwtStrategy } from './infrastructure/auth/jwt.strategy';
import { AuthResolver } from './presentation/graphql/auth.resolver';
import { AuthController } from './presentation/http/auth.controller';

@Module({
  imports: [
    JwtModule.register({}),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    ConfigModule,
  ],
  controllers: [AuthController],
  providers: [AccountClient, JwtStrategy, AuthResolver],
  exports: [JwtModule, PassportModule],
})
export class IdentityModule {}
