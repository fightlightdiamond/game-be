import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { startPublicConsumer } from '@bet-herox/public-bus';

import { RosterService } from './roster.service';

@Injectable()
export class RewardsConsumer implements OnModuleInit, OnModuleDestroy {
  private stop: (() => Promise<void>) | null = null;

  constructor(private readonly roster: RosterService) {}

  async onModuleInit(): Promise<void> {
    const consumer = await startPublicConsumer({
      groupId: 'roster-drops',
      handle: (record) => this.roster.applyPublic(record),
    });
    this.stop = consumer.stop;
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop?.();
  }
}
