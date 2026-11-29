import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import type { PublishedHero, RewardsPaid } from '@bet-herox/contracts';
import {
  InvalidPublicRecord,
  PublicRecord,
  rewardPayouts,
} from '@bet-herox/public-bus';
import {
  allocateStats,
  droppedType,
  OwnedHeroForbidden,
  OwnedHeroMissing,
  resumeLevelUp,
  runLevelUp,
} from '@bet-herox/roster-level';
import type { GemType, LevelSagaPorts } from '@bet-herox/roster-level';

import { CatalogClient } from './catalog-client';
import { CombatEngine } from './combat/combat-engine';
import { MathRandomSource } from './combat/random-source';
import { TraitRegistry } from './combat/traits';
import { nextElo } from './elo';
import { freezeOwned } from './freeze';
import { LedgerClient } from './ledger-client';
import { ChallengeRow, HeroRow, RosterStore } from './roster-store';

export class CatalogHeroMissing extends Error {
  constructor(heroId?: number) {
    super(
      heroId === undefined
        ? 'Catalog hero not found'
        : `Catalog hero ${heroId} not found`,
    );
  }
}

export class SecondHero extends Error {
  constructor(accountId: number) {
    super(`Account ${accountId} already has an owned hero`);
  }
}

export class VersionMoved extends Error {
  constructor() {
    super('A challenge version moved');
  }
}

export class ChallengerMissing extends Error {
  constructor() {
    super('Challenger hero not found');
  }
}

export class CompetitorMissing extends Error {
  constructor() {
    super('Competitor hero not found');
  }
}

@Injectable()
export class RosterService implements OnModuleInit, OnModuleDestroy {
  private readonly combat = new CombatEngine(
    new TraitRegistry(),
    new MathRandomSource(),
  );

  private timer: NodeJS.Timeout | null = null;
  private working = false;

  constructor(
    private readonly store: RosterStore,
    private readonly catalog: CatalogClient,
    private readonly ledger: LedgerClient,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.recover();
    }, 1000);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async heroOf(accountId: number): Promise<Record<string, unknown> | null> {
    const hero = await this.store.findByAccount(accountId);
    return hero ? heroView(hero) : null;
  }

  async claim(
    accountId: number,
    heroId: number,
  ): Promise<Record<string, unknown>> {
    const existing = await this.store.findByAccount(accountId);
    if (existing) {
      throw new SecondHero(accountId);
    }
    const hero = await this.catalog.publishedHero(heroId);
    if (!hero) {
      throw new CatalogHeroMissing();
    }
    const saved = await this.store.insertHero({
      accountId,
      atk: hero.atk,
      atkPoint: 0,
      critRate: hero.critRate,
      critRatePoint: 0,
      def: hero.def,
      defPoint: 0,
      elo: 1600,
      heroId: hero.id,
      hp: hero.hp,
      hpPoint: 0,
      level: 0,
      spd: hero.spd,
      spdPoint: 0,
    });
    if (!saved) {
      throw new SecondHero(accountId);
    }
    return heroView(saved);
  }

  async levelUp(
    ownedHeroId: number,
    accountId: number,
  ): Promise<Record<string, unknown>> {
    await runLevelUp(this.ports(), ownedHeroId, accountId);
    const hero = await this.store.findById(ownedHeroId);
    if (!hero) {
      throw new OwnedHeroMissing();
    }
    return heroView(hero);
  }

  async allocate(
    ownedHeroId: number,
    accountId: number,
    points: {
      atk: number;
      critRate: number;
      def: number;
      hp: number;
      spd: number;
    },
  ): Promise<Record<string, unknown>> {
    const hero = await this.requireOwner(ownedHeroId, accountId);
    const stats = allocateStats(hero.level, points);
    const wrote = await this.store.allocate(hero.id, hero.version, {
      atk: stats.atk,
      atkPoint: points.atk,
      critRate: stats.critRate,
      critRatePoint: points.critRate,
      def: stats.def,
      defPoint: points.def,
      hp: stats.hp,
      hpPoint: points.hp,
      spd: stats.spd,
      spdPoint: points.spd,
    });
    if (!wrote) {
      throw new VersionMoved();
    }
    return heroView(await this.store.findById(hero.id));
  }

  async challenge(
    accountId: number,
    competitorId: number,
  ): Promise<Record<string, unknown>> {
    const home = await this.store.findByAccount(accountId);
    if (!home) {
      throw new ChallengerMissing();
    }
    const away = await this.store.findById(competitorId);
    if (!away) {
      throw new CompetitorMissing();
    }
    const homeHero = await this.published(home.heroId);
    const awayHero = await this.published(away.heroId);
    const result = this.combat.simulate(
      freezeOwned(home.id, home, homeHero),
      freezeOwned(away.id, away, awayHero),
    );
    const homeOutcome: 0 | 1 = result.winnerId === home.id ? 1 : 0;
    const awayOutcome: 0 | 1 = homeOutcome === 1 ? 0 : 1;
    const saved = await this.store.recordChallenge({
      awayElo: nextElo(away.elo, home.elo, awayOutcome),
      awayId: away.id,
      awayVersion: away.version,
      homeElo: nextElo(home.elo, away.elo, homeOutcome),
      homeId: home.id,
      homeVersion: home.version,
      loser: result.loserId,
      participants: [
        { catalogHeroId: home.heroId, ownedHeroId: home.id },
        { catalogHeroId: away.heroId, ownedHeroId: away.id },
      ],
      turnNumber: result.turnNumber,
      turns: JSON.parse(JSON.stringify(result.turns)) as object[],
      winner: result.winnerId,
    });
    if (!saved) {
      throw new VersionMoved();
    }
    return { ...challengeBody(saved), accountId };
  }

  async history(accountId: number): Promise<Array<Record<string, unknown>>> {
    const owned = await this.store.findByAccount(accountId);
    if (!owned) {
      return [];
    }
    const rows = await this.store.challengesFor(owned.id);
    return rows.map((row) => challengeBody(row));
  }

  async leaderboard(
    page: number,
    limit: number,
  ): Promise<Array<Record<string, unknown>>> {
    const rows = await this.store.leaderboard(page, limit);
    return rows.map((row) => heroView(row));
  }

  async levelUpGem(
    accountId: number,
    type: GemType,
    level: number,
    spent: number,
  ): Promise<{ gained: boolean }> {
    const roll = 1 + Math.floor(Math.random() * 100);
    return this.store.levelUpGem(accountId, type, level, spent, roll);
  }

  async applyPublic(record: PublicRecord): Promise<void> {
    if (record.kind !== 'RewardsPaid') {
      return;
    }
    const payouts = rewardPayouts(record.body);
    if (!payouts) {
      throw new InvalidPublicRecord();
    }
    for (const payout of payouts) {
      const type = droppedType(
        1 + Math.floor(Math.random() * 100),
        Math.floor(Math.random() * 6),
      );
      await this.store.dropFromOutbox(
        record.outboxId,
        `payout:${payout.matchId}:${payout.accountId}`,
        payout.accountId,
        type,
      );
    }
  }

  async rewardsPaid(event: RewardsPaid): Promise<void> {
    for (const payout of event.payouts ?? []) {
      const type = droppedType(
        1 + Math.floor(Math.random() * 100),
        Math.floor(Math.random() * 6),
      );
      await this.store.dropOnce(
        `payout:${event.matchId}:${payout.accountId}`,
        payout.accountId,
        type,
      );
    }
  }

  async recover(): Promise<void> {
    if (this.working) {
      return;
    }
    this.working = true;
    try {
      const rows = await this.store.recoverable();
      for (const row of rows) {
        try {
          await resumeLevelUp(this.ports(), row);
        } catch (error) {
          const reason = (error as { reason?: string }).reason;
          if (reason === 'insufficient' || reason === 'missing') {
            continue;
          }
          if (
            error instanceof OwnedHeroMissing ||
            error instanceof OwnedHeroForbidden
          ) {
            continue;
          }
          throw error;
        }
      }
    } finally {
      this.working = false;
    }
  }

  private async requireOwner(
    ownedHeroId: number,
    accountId: number,
  ): Promise<HeroRow> {
    const hero = await this.store.findById(ownedHeroId);
    if (!hero) {
      throw new OwnedHeroMissing();
    }
    if (hero.accountId !== accountId) {
      throw new OwnedHeroForbidden();
    }
    return hero;
  }

  private async published(heroId: number): Promise<PublishedHero> {
    const hero = await this.catalog.publishedHero(heroId);
    if (!hero) {
      throw new CatalogHeroMissing(heroId);
    }
    return hero;
  }

  private ports(): LevelSagaPorts {
    return {
      credit: (accountId, amount, idempotencyKey) =>
        this.ledger.credit(accountId, amount, idempotencyKey),
      debit: (accountId, amount, idempotencyKey) =>
        this.ledger.debit(accountId, amount, idempotencyKey),
      insertStarted: (row) => this.store.insertSaga(row),
      mark: (ownedHeroId, currentLevel, state) =>
        this.store.markSaga(ownedHeroId, currentLevel, state),
      readHero: async (ownedHeroId) => {
        const hero = await this.store.findById(ownedHeroId);
        return hero ? { accountId: hero.accountId, level: hero.level } : null;
      },
      readSaga: (ownedHeroId, currentLevel) =>
        this.store.readSaga(ownedHeroId, currentLevel),
      writeLevel: (ownedHeroId, currentLevel) =>
        this.store.writeLevel(ownedHeroId, currentLevel),
    };
  }
}

function heroView(row: HeroRow): Record<string, unknown> {
  return {
    accountId: row.accountId,
    atkPointValue: row.atkPoint,
    atkValue: row.atk,
    critRatePointValue: row.critRatePoint,
    critRateValue: row.critRate,
    defPointValue: row.defPoint,
    defValue: row.def,
    eloValue: row.elo,
    heroId: row.heroId,
    hpPointValue: row.hpPoint,
    hpValue: row.hp,
    id: row.id,
    levelValue: row.level,
    spdPointValue: row.spdPoint,
    spdValue: row.spd,
  };
}

function challengeBody(row: ChallengeRow): Record<string, unknown> {
  return {
    id: row.id,
    loser: row.loser,
    participants: row.participants,
    turnNumber: row.turnNumber,
    turns: row.turns,
    winner: row.winner,
  };
}
