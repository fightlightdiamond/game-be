import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GemLevelUpFinished } from '../../../domain/events/gem-level-up-finished.event';
import {
  GEM_REPOSITORY,
  GemRepository,
} from '../../../domain/repositories/gem.repository';
import { ROLL, Roll } from '../../../domain/roll';
import { LevelUpGemCommand } from './level-up-gem.command';

@CommandHandler(LevelUpGemCommand)
export class LevelUpGemHandler implements ICommandHandler<LevelUpGemCommand> {
  constructor(
    @Inject(GEM_REPOSITORY)
    private readonly gems: GemRepository,
    @Inject(ROLL)
    private readonly roll: Roll,
    @Inject(EventBus)
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: LevelUpGemCommand): Promise<{ gained: boolean }> {
    const result = await this.gems.levelUpGem(
      command.accountId,
      command.type,
      command.level,
      command.spent,
      this.roll.between(1, 100),
    );
    this.eventBus.publish(
      new GemLevelUpFinished(
        command.accountId,
        command.type,
        command.level,
        command.spent,
        result.gained,
      ),
    );
    return result;
  }
}
