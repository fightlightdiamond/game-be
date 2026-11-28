import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Turn } from '../../../../combat/domain/value-objects/turn';
import { Challenge, ChallengeParticipant } from '../../../domain/challenge';
import { OwnedHero } from '../../../domain/owned-hero';
import { ChallengeRepository } from '../../../domain/repositories/challenge.repository';
import { ChallengeOrmEntity } from './challenge.orm-entity';
import { toOwnedColumns } from './owned-hero.mapper';
import { OwnedHeroOrmEntity } from './owned-hero.orm-entity';

@Injectable()
export class TypeOrmChallengeRepository implements ChallengeRepository {
  constructor(
    @InjectRepository(ChallengeOrmEntity)
    private readonly orm: Repository<ChallengeOrmEntity>,
  ) {}

  async save(challenge: Challenge): Promise<Challenge> {
    const ormEntity = this.toOrm(challenge);
    const saved = await this.orm.save(ormEntity);
    return this.toDomain(saved);
  }

  async record(
    home: OwnedHero,
    away: OwnedHero,
    challenge: Challenge,
  ): Promise<Challenge> {
    return this.orm.manager.transaction(async (manager) => {
      const heroes = manager.getRepository(OwnedHeroOrmEntity);
      await heroes.save(toOwnedColumns(home));
      await heroes.save(toOwnedColumns(away));
      const saved = await manager
        .getRepository(ChallengeOrmEntity)
        .save(this.toOrm(challenge));
      return this.toDomain(saved);
    });
  }

  async findByOwnedHeroId(ownedHeroId: number): Promise<Challenge[]> {
    const rows = await this.orm
      .createQueryBuilder('challenge')
      .where(
        'challenge.winner = :ownedHeroId OR challenge.loser = :ownedHeroId',
        { ownedHeroId },
      )
      .getMany();
    return rows.map((row) => this.toDomain(row));
  }

  private toDomain(row: ChallengeOrmEntity): Challenge {
    return new Challenge(
      row.id,
      participantsOf(row.hero_info),
      turnsOf(row.turns),
      row.turn_number,
      row.winner,
      row.loser,
    );
  }

  private toOrm(challenge: Challenge): ChallengeOrmEntity {
    const row = new ChallengeOrmEntity();
    if (challenge.id) {
      row.id = challenge.id;
    }
    row.hero_info = JSON.stringify(challenge.participants);
    row.turns = JSON.stringify(challenge.turns);
    row.start_time = Date.now().toString();
    row.turn_number = challenge.turnNumber;
    row.status = 3;
    row.winner = challenge.winner;
    row.loser = challenge.loser;
    row.type = 0;
    return row;
  }
}

function participantsOf(
  raw: string | null,
): [ChallengeParticipant, ChallengeParticipant] {
  const parsed = parseJson(raw);
  const rows = Array.isArray(parsed) ? parsed : [];
  const pair = [0, 1].map((index) => {
    const row = (rows[index] ?? {}) as Record<string, unknown>;
    return {
      ownedHeroId: Number(row.ownedHeroId ?? row.id ?? 0),
      catalogHeroId: Number(row.catalogHeroId ?? row.heroId ?? 0),
    };
  });
  return [pair[0], pair[1]];
}

function turnsOf(raw: string | null): Turn[] {
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.map((item) => {
    const row = item as Record<string, unknown>;
    return new Turn(
      Number(row.turnNumber),
      Number(row.attackerId),
      Number(row.defenderId),
      Number(row.damage),
      Number(row.skillDamage),
      Number(row.attackerHpAfter),
      Number(row.defenderHpAfter),
      Boolean(row.isCrit),
      Boolean(row.isActiveSkill),
    );
  });
}

function parseJson(raw: string | null): unknown {
  if (!raw) {
    return [];
  }
  return JSON.parse(raw);
}
