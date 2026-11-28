import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { HttpException, HttpStatus, Inject } from '@nestjs/common';
import { CatalogClient } from '../../../../catalog-client/catalog-client';
import { OwnedHeroClaimed } from '../../../domain/events/owned-hero-claimed.event';
import { OwnedHero } from '../../../domain/owned-hero';
import {
  OwnedHeroRepository,
  OWNED_HERO_REPOSITORY,
} from '../../../domain/repositories/owned-hero.repository';
import { ClaimOwnedHeroCommand } from './claim-owned-hero.command';

@CommandHandler(ClaimOwnedHeroCommand)
export class ClaimOwnedHeroHandler
  implements ICommandHandler<ClaimOwnedHeroCommand>
{
  constructor(
    @Inject(OWNED_HERO_REPOSITORY)
    private readonly heroes: OwnedHeroRepository,
    @Inject(EventBus)
    private readonly eventBus: EventBus,
    private readonly catalog: CatalogClient,
  ) {}

  async execute(command: ClaimOwnedHeroCommand): Promise<OwnedHero> {
    const existing = await this.heroes.findByAccountId(command.accountId);
    const hero = await this.catalog.publishedHero(command.heroId);
    if (!hero) {
      throw new HttpException('Catalog hero not found', HttpStatus.NOT_FOUND);
    }
    const owned = OwnedHero.claim(command.accountId, hero.id, hero, existing);
    const saved = await this.heroes.save(owned);
    this.eventBus.publish(
      new OwnedHeroClaimed(saved.accountId, saved.id, saved.heroId),
    );
    return saved;
  }
}
