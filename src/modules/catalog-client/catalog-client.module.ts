import { Global, Module } from '@nestjs/common';

import { CatalogClient } from './catalog-client';
import { HeroController } from './hero.controller';

@Global()
@Module({
  controllers: [HeroController],
  providers: [CatalogClient],
  exports: [CatalogClient],
})
export class CatalogClientModule {}
