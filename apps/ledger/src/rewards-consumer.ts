import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { startPublicConsumer } from '@bet-herox/public-bus';

import { LedgerAccounts } from './ledger-accounts';

@Injectable()
export class RewardsConsumer implements OnModuleInit, OnModuleDestroy {
  private stop: (() => Promise<void>) | null = null;

  constructor(private readonly accounts: LedgerAccounts) {}

  async onModuleInit(): Promise<void> {
    const consumer = await startPublicConsumer({
      groupId: 'ledger-rewards',
      handle: (record) => this.accounts.applyPublic(record),
    });
    this.stop = consumer.stop;
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop?.();
  }
}
