import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { AccountClient } from '../../../account-client/account-client';

@Resolver('Auth')
export class AuthResolver {
  constructor(
    private readonly accounts: AccountClient,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Query(() => String)
  hello(): string {
    return 'Hello world';
  }

  @Mutation(() => String, { nullable: true })
  async signIn(
    @Args('email') email: string,
    @Args('password') password: string,
  ): Promise<string> {
    const account = await this.accounts.signIn(email, password);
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
    return token;
  }

  @Mutation(() => String, { nullable: true })
  async signup(
    @Args('email') email: string,
    @Args('password') password: string,
  ): Promise<string> {
    await this.accounts.register(email, password);
    return 'registered';
  }
}
