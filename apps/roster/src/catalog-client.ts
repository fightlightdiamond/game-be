import { Injectable } from '@nestjs/common';

import type { PublishedHero } from '@bet-herox/contracts';
import { internalHeaders } from '@bet-herox/service-host';

@Injectable()
export class CatalogClient {
  private readonly origin = (
    process.env.CATALOG_URL ?? 'http://127.0.0.1:3011'
  ).replace(/\/$/, '');

  async publishedHero(id: number): Promise<PublishedHero | null> {
    const response = await fetch(`${this.origin}/published-heroes/${id}`, {
      headers: internalHeaders(),
    });
    if (response.status === 404) {
      return null;
    }
    if (response.status !== 200) {
      throw new Error(
        `Catalog /published-heroes/${id} returned ${response.status}`,
      );
    }
    return (await response.json()) as PublishedHero;
  }
}
