import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Job, Queue } from 'bull';

import { HouseMatches } from './house-matches';

const REVEAL_DELAY_MS = 2 * 60 * 1000;
const SETTLE_DELAY_MS = 5 * 60 * 1000;

@Injectable()
export class MatchClock implements OnModuleInit {
  constructor(
    @InjectQueue('bet')
    private readonly betQueue: Queue,
    private readonly matches: HouseMatches,
  ) {}

  onModuleInit(): void {
    this.matches.bindCreated(async (matchId) => {
      await this.betQueue.add(
        'FIGHT_QUEUE',
        { id: matchId },
        { delay: REVEAL_DELAY_MS },
      );
      await this.betQueue.add(
        'REWARD_QUEUE',
        { id: matchId },
        { delay: SETTLE_DELAY_MS },
      );
    });
  }

  @Cron('0 */3 * * * *')
  async openOnSchedule(): Promise<void> {
    await this.matches.open();
  }
}

@Processor('bet')
export class MatchDelayConsumer {
  constructor(private readonly matches: HouseMatches) {}

  @Process('FIGHT_QUEUE')
  async reveal(job: Job<{ id: number }>): Promise<void> {
    await this.matches.reveal(job.data.id);
  }

  @Process('REWARD_QUEUE')
  async settle(job: Job<{ id: number }>): Promise<void> {
    await this.matches.settle(job.data.id);
  }
}
