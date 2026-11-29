import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { producePublic, type PublicRecord } from '@bet-herox/public-bus';

import { HouseMatches } from './house-matches';
import { MatchStore } from './match-store';
import {
  afterFailure,
  classifyDeliveryFailure,
  fullJitter,
  InvalidPayload,
  payloadIsValid,
} from './retry';

@Injectable()
export class OutboxPublisher implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private working = false;

  constructor(
    private readonly matches: HouseMatches,
    private readonly store: MatchStore,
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
        try {
          await this.deliver(row);
          await this.store.markPublished(row.id);
        } catch (error) {
          await this.hold(row, error);
        }
      }
    } finally {
      this.working = false;
    }
  }

  async replay(record: PublicRecord): Promise<void> {
    if (!Number.isInteger(record.outboxId) || record.outboxId <= 0) {
      throw new InvalidPayload();
    }
    await producePublic({
      attempt: 0,
      body: record.body,
      kind: record.kind,
      outboxId: record.outboxId,
      traceId: record.traceId,
    });
  }

  private async deliver(row: {
    id: number;
    kind: string;
    payload: Record<string, unknown>;
    traceId?: string | null;
  }): Promise<void> {
    if (!payloadIsValid(row.kind, row.payload)) {
      throw new InvalidPayload();
    }
    await producePublic({
      attempt: 0,
      body: row.payload,
      kind: row.kind,
      outboxId: row.id,
      traceId: row.traceId ?? undefined,
    });
  }

  private async hold(
    row: { attempts: number; id: number },
    error: unknown,
  ): Promise<void> {
    const decision = afterFailure(row.attempts, classifyDeliveryFailure(error));
    if (decision.disposition === 'pending') {
      await this.store.schedule(
        row.id,
        decision.attempts,
        fullJitter(decision.attempts, Math.random),
      );
      return;
    }
    await this.store.setDisposition(
      row.id,
      decision.disposition,
      decision.disposition === 'parked' ? decision.attempts : undefined,
    );
  }
}
