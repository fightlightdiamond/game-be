import {
  CommandHandler,
  EventBus,
  ICommandHandler,
  QueryBus,
} from '@nestjs/cqrs';
import { HttpException, HttpStatus, Inject } from '@nestjs/common';
import { PublishedHero } from '../../../../hero-catalog/application/published-hero';
import { GetPublishedHeroQuery } from '../../../../hero-catalog/application/queries/get-published-hero/get-published-hero.query';
import { CombatEngine } from '../../../../combat/domain/combat-engine';
import { Challenge } from '../../../domain/challenge';
import { ChallengeCompleted } from '../../../domain/events/challenge-completed.event';
import { nextElo } from '../../../domain/elo';
import {
  CHALLENGE_REPOSITORY,
  ChallengeRepository,
} from '../../../domain/repositories/challenge.repository';
import {
  OWNED_HERO_REPOSITORY,
  OwnedHeroRepository,
} from '../../../domain/repositories/owned-hero.repository';
import { ChallengeCommand } from './challenge.command';
import { freezeOwned } from './freeze-fighter';

@CommandHandler(ChallengeCommand)
export class ChallengeHandler implements ICommandHandler<ChallengeCommand> {
  constructor(
    @Inject(OWNED_HERO_REPOSITORY)
    private readonly ownedHeroes: OwnedHeroRepository,
    @Inject(CHALLENGE_REPOSITORY)
    private readonly challenges: ChallengeRepository,
    private readonly combatEngine: CombatEngine,
    private readonly queryBus: QueryBus,
    @Inject(EventBus)
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: ChallengeCommand) {
    const home = await this.ownedHeroes.findByAccountId(command.accountId);
    if (!home) {
      throw new HttpException(
        'Challenger hero not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const away = await this.ownedHeroes.findById(command.competitorId);
    if (!away) {
      throw new HttpException(
        'Competitor hero not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const homeHero = await this.catalogHero(home.heroId);
    const awayHero = await this.catalogHero(away.heroId);
    const homeFighter = freezeOwned(home.id, home, homeHero);
    const awayFighter = freezeOwned(away.id, away, awayHero);
    const result = this.combatEngine.simulate(homeFighter, awayFighter);

    const homeOutcome: 0 | 1 = result.winnerId === home.id ? 1 : 0;
    const awayOutcome: 0 | 1 = homeOutcome === 1 ? 0 : 1;
    home.setElo(nextElo(home.elo, away.elo, homeOutcome));
    away.setElo(nextElo(away.elo, home.elo, awayOutcome));

    await this.ownedHeroes.save(home);
    await this.ownedHeroes.save(away);

    const saved = await this.challenges.save(
      Challenge.create(
        [
          { ownedHeroId: home.id, catalogHeroId: home.heroId },
          { ownedHeroId: away.id, catalogHeroId: away.heroId },
        ],
        result.turns,
        result.turnNumber,
        result.winnerId,
        result.loserId,
      ),
    );
    this.eventBus.publish(
      new ChallengeCompleted(
        saved.id,
        command.accountId,
        home.id,
        away.id,
        result.winnerId,
        result.loserId,
        home.elo,
        away.elo,
      ),
    );
    return {
      id: saved.id,
      participants: saved.participants,
      turns: saved.turns,
      turnNumber: saved.turnNumber,
      winner: saved.winner,
      loser: saved.loser,
      accountId: command.accountId,
    };
  }

  private async catalogHero(heroId: number): Promise<PublishedHero> {
    const hero = await this.queryBus.execute<
      GetPublishedHeroQuery,
      PublishedHero | null
    >(new GetPublishedHeroQuery(heroId));
    if (!hero) {
      throw new HttpException(
        `Catalog hero ${heroId} not found`,
        HttpStatus.NOT_FOUND,
      );
    }
    return hero;
  }
}
