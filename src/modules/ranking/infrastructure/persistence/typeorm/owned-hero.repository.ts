import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LEDGER, Ledger } from '../../../../ledger/domain/ledger';
import { OwnedHero } from '../../../domain/owned-hero';
import { LeaderboardQuery } from '../../../domain/leaderboard.query';
import { OwnedHeroRepository } from '../../../domain/repositories/owned-hero.repository';
import { levelUpIn } from './level-up.in';
import { rowToOwned, toOwnedColumns } from './owned-hero.mapper';
import { OwnedHeroOrmEntity } from './owned-hero.orm-entity';

@Injectable()
export class TypeOrmOwnedHeroRepository
  implements OwnedHeroRepository, LeaderboardQuery
{
  constructor(
    @InjectRepository(OwnedHeroOrmEntity)
    private readonly orm: Repository<OwnedHeroOrmEntity>,
    @Inject(LEDGER)
    private readonly ledger: Ledger,
  ) {}

  async findById(id: number): Promise<OwnedHero | null> {
    const row = await this.orm.findOne({ where: { id } });
    return row ? rowToOwned(row) : null;
  }

  async findByAccountId(accountId: number): Promise<OwnedHero | null> {
    const row = await this.orm.findOne({ where: { account_id: accountId } });
    return row ? rowToOwned(row) : null;
  }

  async save(hero: OwnedHero): Promise<OwnedHero> {
    const saved = await this.orm.save(toOwnedColumns(hero));
    return rowToOwned(saved);
  }

  async levelUp(hero: OwnedHero, fee: number): Promise<OwnedHero> {
    return levelUpIn(this.ledger, hero, fee, (next) =>
      this.orm.manager.transaction(async (manager) => {
        const saved = await manager
          .getRepository(OwnedHeroOrmEntity)
          .save(toOwnedColumns(next));
        return rowToOwned(saved);
      }),
    );
  }

  async find(options: { page: number; limit: number }): Promise<OwnedHero[]> {
    const rows = await this.orm.find({
      order: { elo: 'DESC' },
      take: options.limit,
      skip: (options.page - 1) * options.limit,
    });
    return rows.map((row) => rowToOwned(row));
  }
}
