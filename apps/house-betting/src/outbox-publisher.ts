import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { HouseMatches } from './house-matches';
import { LedgerClient } from './ledger-client';
import { MatchStore } from './match-store';
import { RosterClient } from './roster-client';

@Injectable()
export class OutboxPublisher implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private working = false;

  constructor(
    private readonly matches: HouseMatches,
    private readonly store: MatchStore,
    private readonly ledger: LedgerClient,
    private readonly roster: RosterClient,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.publishPending();
    }, 1000);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async publishPending(): Promise<void> {
    if (this.working) {
      return;
    }
    this.working = true;
    try {
      await this.matches.recover();
      const pending = await this.store.unpublishedRewards();
      for (const row of pending) {
        await this.ledger.rewardsPaid(row.payload);
        await this.roster.rewardsPaid(row.payload);
        await this.store.markPublished(row.id);
      }
    } finally {
      this.working = false;
    }
  }
}
