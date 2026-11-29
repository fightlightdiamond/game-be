import { Injectable, OnModuleInit } from '@nestjs/common';

import type { PublishedHero } from '@bet-herox/contracts';
import {
  MatchMissing,
  resumeStake,
  runPlaceStake,
  StakeNotAllowed,
  StaleToken,
  statisticsFromOpened,
} from '@bet-herox/match-stream';
import type { SagaRow, StakeSagaPorts } from '@bet-herox/match-stream';
import { setExtraMetricSamples } from '@bet-herox/service-host';
import {
  outcomeOf,
  StakePressure,
  type StakeOutcome,
} from '@bet-herox/stake-pressure';

import { CatalogClient } from './catalog-client';
import { CombatEngine } from './combat/combat-engine';
import { Fighter } from './combat/fighter';
import { MathRandomSource } from './combat/random-source';
import { TraitRegistry } from './combat/traits';
import { LedgerClient } from './ledger-client';
import { MatchStore } from './match-store';
import { StakeRed } from './stake-red';

@Injectable()
export class HouseMatches implements OnModuleInit {
  private readonly combat = new CombatEngine(
    new TraitRegistry(),
    new MathRandomSource(),
  );

  private readonly pressure = new StakePressure();
  private readonly red = new StakeRed();

  private onCreated: (matchId: number) => Promise<void> = () =>
    Promise.resolve();

  constructor(
    private readonly store: MatchStore,
    private readonly catalog: CatalogClient,
    private readonly ledger: LedgerClient,
  ) {}

  onModuleInit(): void {
    setExtraMetricSamples(() => {
      const totals = this.red.totals();
      return [
        {
          name: 'stake_requests_total',
          help: 'Stake requests',
          type: 'counter',
          value: totals.requests,
        },
        {
          name: 'stake_errors_total',
          help: 'Stake requests that failed',
          type: 'counter',
          value: totals.errors,
        },
        {
          name: 'stake_deadline_breaches_total',
          help: 'Stake requests past the deadline',
          type: 'counter',
          value: totals.breaches,
        },
        {
          name: 'stake_latency_ms_sum',
          help: 'Sum of stake latency in milliseconds',
          type: 'counter',
          value: totals.latencyMsSum,
        },
      ];
    });
  }

  bindCreated(handler: (matchId: number) => Promise<void>): void {
    this.onCreated = handler;
  }

  meter(): ReturnType<StakePressure['meter']> {
    return this.pressure.meter();
  }

  recordStake(latencyMs: number, failed: boolean, deadline: boolean): void {
    this.red.record(latencyMs, failed, deadline);
  }

  redMeter(): ReturnType<StakeRed['snapshot']> {
    return this.red.snapshot();
  }

  async open(): Promise<{ created: boolean; view: Record<string, unknown> }> {
    const [home, away] = await this.catalog.pair();
    const result = this.combat.simulate(freeze(home), freeze(away));
    const opened = await this.store.open({
      fighters: [card(home), card(away)],
      loserId: result.loserId,
      openedAt: Date.now().toString(),
      turnNumber: result.turnNumber,
      turns: JSON.parse(JSON.stringify(result.turns)) as object[],
      winnerId: result.winnerId,
    });
    if (opened.created) {
      await this.onCreated(opened.matchId);
    }
    return { created: opened.created, view: opened.view };
  }

  async grantClock(holder: string): ReturnType<MatchStore['grantClock']> {
    return this.store.grantClock(holder);
  }

  async reveal(matchId: number, token: number): Promise<void> {
    const decision = await this.store.apply(matchId, {
      expectedVersion: 0,
      matchId,
      token,
      type: 'reveal',
    });
    if (decision.kind === 'refuse' && decision.reason === 'stale') {
      throw new StaleToken();
    }
  }

  async settle(matchId: number, token: number): Promise<boolean> {
    const decision = await this.store.apply(matchId, {
      expectedVersion: 0,
      matchId,
      token,
      type: 'settle',
    });
    if (decision.kind === 'unchanged') {
      return false;
    }
    if (decision.kind === 'refuse' && decision.reason === 'stale') {
      throw new StaleToken();
    }
    if (decision.kind === 'refuse') {
      throw new Error(decision.message);
    }
    await this.open();
    return true;
  }

  async placeStake(
    input: Omit<SagaRow, 'state'>,
    deadline: number | null = null,
    traceId: string | null = null,
  ): Promise<Omit<SagaRow, 'state'>> {
    return runPlaceStake(this.ports(deadline, traceId), input);
  }

  async recover(): Promise<void> {
    const rows = await this.store.recoverable();
    for (const row of rows) {
      try {
        await resumeStake(this.ports(null), row);
      } catch (error) {
        if (error instanceof StakeNotAllowed || error instanceof MatchMissing) {
          continue;
        }
        const ledgerError = error as {
          name?: string;
          reason?: string;
          status?: number;
        };
        if (
          ledgerError.reason === 'insufficient' ||
          ledgerError.reason === 'missing'
        ) {
          continue;
        }
        if (
          ledgerError.name === 'AbortError' ||
          ledgerError.name === 'FetchError' ||
          ledgerError.name === 'TimeoutError' ||
          ledgerError.name === 'TypeError' ||
          ledgerError.status === 503
        ) {
          continue;
        }
        throw error;
      }
    }
  }

  async current(): Promise<Record<string, unknown> | null> {
    return this.store.current();
  }

  async find(matchId: number): Promise<Record<string, unknown> | null> {
    return this.store.find(matchId);
  }

  async statistics(heroId?: number): Promise<Array<Record<string, unknown>>> {
    const opened = await this.store.openedMatches();
    return statisticsFromOpened(opened, heroId);
  }

  async stake(
    accountId: number,
    matchId: number,
  ): Promise<Omit<SagaRow, 'state'> | null> {
    const row = await this.store.readSaga(matchId, accountId);
    if (!row || row.state === 'Compensated') {
      return null;
    }
    return {
      accountId: row.accountId,
      amount: row.amount,
      heroId: row.heroId,
      matchId: row.matchId,
    };
  }

  private ports(
    deadline: number | null,
    traceId: string | null = null,
  ): StakeSagaPorts {
    let debitOutcome: StakeOutcome | null = null;
    let startedAt = 0;
    return {
      appendStake: async (row) => {
        const decision = await this.store.apply(row.matchId, {
          accountId: row.accountId,
          amount: row.amount,
          expectedVersion: 0,
          heroId: row.heroId,
          matchId: row.matchId,
          type: 'stake',
        });
        if (decision.kind === 'append') {
          return { factPresent: true, outcome: 'accepted' };
        }
        if (decision.kind === 'unchanged') {
          return { factPresent: false, outcome: 'refused' };
        }
        if (decision.reason === 'version') {
          throw new Error(decision.message);
        }
        if (
          decision.message === 'An account places one stake on a house match'
        ) {
          return { factPresent: true, outcome: 'accepted' };
        }
        return { factPresent: false, outcome: 'refused' };
      },
      begin: () => {
        this.pressure.admit();
        startedAt = Date.now();
      },
      credit: (accountId, amount, idempotencyKey) =>
        this.ledger.credit(accountId, amount, idempotencyKey),
      debit: async (accountId, amount, idempotencyKey) => {
        try {
          await this.ledger.debit(
            accountId,
            amount,
            idempotencyKey,
            deadline,
            traceId,
          );
          debitOutcome = 'reached';
        } catch (error) {
          debitOutcome = outcomeOf(error);
          throw error;
        }
      },
      end: () => {
        this.pressure.finish(debitOutcome ?? 'local', startedAt);
      },
      insertStarted: (row) => this.store.insertSaga(row, traceId),
      mark: (matchId, accountId, state) =>
        this.store.mark(matchId, accountId, state),
      readMatch: (matchId) => this.store.load(matchId),
      readSaga: (matchId, accountId) => this.store.readSaga(matchId, accountId),
    };
  }
}

function card(hero: PublishedHero) {
  return {
    element: hero.element,
    id: hero.id,
    name: hero.name,
    position: hero.position,
  };
}

function freeze(hero: PublishedHero): Fighter {
  return new Fighter(
    hero.id,
    hero.name,
    hero.hp,
    hero.hp,
    hero.atk,
    hero.atk,
    hero.def,
    hero.def,
    hero.spd,
    hero.critRate,
    hero.critDmg,
    hero.dodge,
    hero.effectResistance,
    hero.intrinsicStatus,
  );
}
