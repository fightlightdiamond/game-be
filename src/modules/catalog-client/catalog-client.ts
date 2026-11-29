import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import { internalHeaders } from '../internal-call';
import { PublishedHero } from './published-hero';

@Injectable()
export class CatalogClient {
  private readonly origin = (
    process.env.CATALOG_URL ?? 'http://127.0.0.1:3011'
  ).replace(/\/$/, '');

  async publishedHero(id: number): Promise<PublishedHero | null> {
    const { status, body } = await this.get(`/published-heroes/${id}`);
    if (status === 404) {
      return null;
    }
    this.requireOk(status);
    return body as PublishedHero;
  }

  async publishedHeroes(): Promise<PublishedHero[]> {
    const { status, body } = await this.get('/published-heroes');
    this.requireOk(status);
    return body as PublishedHero[];
  }

  async publishedPair(): Promise<[PublishedHero, PublishedHero]> {
    const { status, body } = await this.get('/published-heroes/pair');
    this.requireOk(status);
    return body as [PublishedHero, PublishedHero];
  }

  async heroReads(): Promise<unknown> {
    const { status, body } = await this.get('/heroes');
    this.requireOk(status);
    return body;
  }

  async heroRead(id: number): Promise<unknown> {
    const { status, body } = await this.get(`/heroes/${id}`);
    if (status === 404) {
      return null;
    }
    this.requireOk(status);
    return body;
  }

  private requireOk(status: number): void {
    if (status !== 200) {
      throw new HttpException({ error: 'upstream' }, HttpStatus.BAD_GATEWAY);
    }
  }

  private async get(path: string): Promise<{ body: unknown; status: number }> {
    const response = await fetch(`${this.origin}${path}`, {
      headers: internalHeaders(),
    });
    const text = await response.text();
    if (text.length === 0) {
      return { body: null, status: response.status };
    }
    try {
      return { body: JSON.parse(text) as unknown, status: response.status };
    } catch {
      return { body: text, status: response.status };
    }
  }
}
