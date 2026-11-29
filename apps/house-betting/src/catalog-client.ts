import { Injectable } from '@nestjs/common';

import type { PublishedHero } from '@bet-herox/contracts';

@Injectable()
export class CatalogClient {
  private readonly origin = (
    process.env.CATALOG_URL ?? 'http://127.0.0.1:3011'
  ).replace(/\/$/, '');

  async pair(): Promise<[PublishedHero, PublishedHero]> {
    const response = await fetch(`${this.origin}/published-heroes/pair`);
    if (response.status !== 200) {
      throw new Error(
        `Catalog /published-heroes/pair returned ${response.status}`,
      );
    }
    return (await response.json()) as [PublishedHero, PublishedHero];
  }
}
