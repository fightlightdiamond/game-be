import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { startPublicConsumer } from '@bet-herox/public-bus';

import { PublicEventConsumer } from './public-event.consumer';

@Injectable()
export class KafkaInbox implements OnModuleInit, OnModuleDestroy {
  private stop: (() => Promise<void>) | null = null;

  constructor(private readonly events: PublicEventConsumer) {}

  async onModuleInit(): Promise<void> {
    const consumer = await startPublicConsumer({
      groupId: 'notification-sockets',
      handle: (record) => this.events.consumeRecord(record),
    });
    this.stop = consumer.stop;
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop?.();
  }
}
