import { Module } from '@nestjs/common';

import { IdentityModule } from '../identity/identity.module';
import { HouseBettingClient } from '../house-betting-client/house-betting-client';
import { HouseMatchController } from './presentation/http/house-match.controller';
import { StakeController } from './presentation/http/stake.controller';

@Module({
  imports: [IdentityModule],
  controllers: [StakeController, HouseMatchController],
  providers: [HouseBettingClient],
})
export class HouseBettingModule {}
