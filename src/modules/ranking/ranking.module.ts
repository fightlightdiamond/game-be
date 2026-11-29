import { Module } from '@nestjs/common';

import { IdentityModule } from '../identity/identity.module';
import { RosterClient } from '../roster-client/roster-client';
import { ChallengeController } from './presentation/http/challenge.controller';
import { GemController } from './presentation/http/gem.controller';
import { OwnedHeroController } from './presentation/http/owned-hero.controller';

@Module({
  imports: [IdentityModule],
  controllers: [OwnedHeroController, ChallengeController, GemController],
  providers: [RosterClient],
})
export class RankingModule {}
