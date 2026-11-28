import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { HttpException, HttpStatus, Inject } from '@nestjs/common';
import {
  OWNED_HERO_REPOSITORY,
  OwnedHeroRepository,
} from '../../../domain/repositories/owned-hero.repository';
import { OwnedHeroLeveled } from '../../../domain/events/owned-hero-leveled.event';
import { OwnedHero } from '../../../domain/owned-hero';
import { LevelUpOwnedHeroCommand } from './level-up-owned-hero.command';

@CommandHandler(LevelUpOwnedHeroCommand)
export class LevelUpOwnedHeroHandler
  implements ICommandHandler<LevelUpOwnedHeroCommand>
{
  constructor(
    @Inject(OWNED_HERO_REPOSITORY)
    private readonly ownedHeroes: OwnedHeroRepository,
    @Inject(EventBus)
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: LevelUpOwnedHeroCommand): Promise<OwnedHero> {
    const hero = await this.ownedHeroes.findById(command.ownedHeroId);
    if (!hero) {
      throw new HttpException('Owned hero not found', HttpStatus.NOT_FOUND);
    }
    if (hero.accountId !== command.accountId) {
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }

    const cost = Math.pow(2, hero.level + 1);
    const saved = await this.ownedHeroes.levelUp(hero, cost);
    this.eventBus.publish(
      new OwnedHeroLeveled(command.accountId, saved.id, saved.level, cost),
    );
    return saved;
  }
}
