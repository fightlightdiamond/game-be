import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';

import { HouseMatches } from './house-matches';
import { LedgerClient } from './ledger-client';
import { MatchStore } from './match-store';
import { NotificationClient } from './notification-client';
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
    private readonly notification: NotificationClient,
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
      const pending = await this.store.unpublished();
      for (const row of pending) {
        if (row.kind === 'RewardsPaid') {
          const paid = row.payload as unknown as RewardsPaid;
          await this.ledger.rewardsPaid(paid);
          await this.roster.rewardsPaid(paid);
        }
        await this.notification.deliver(row.kind, row.payload);
        await this.store.markPublished(row.id);
      }
    } finally {
      this.working = false;
    }
  }
}
