import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import { internalHeaders } from '../internal-call';

type RefusalBody = {
  accountId?: number;
  amount?: number;
  error?: string;
  message?: string;
};

@Injectable()
export class RosterClient {
  private readonly origin = (
    process.env.ROSTER_URL ?? 'http://127.0.0.1:3014'
  ).replace(/\/$/, '');

  async hero(accountId: number): Promise<unknown> {
    return this.ok(`/owned-heroes?accountId=${accountId}`);
  }

  async claim(accountId: number, heroId: number): Promise<unknown> {
    return this.send('/owned-heroes/claim', { accountId, heroId });
  }

  async levelUp(ownedHeroId: number, accountId: number): Promise<unknown> {
    return this.send(`/owned-heroes/${ownedHeroId}/level-up`, { accountId });
  }

  async allocate(
    ownedHeroId: number,
    accountId: number,
    points: {
      atk_point: number;
      crit_rate_point: number;
      def_point: number;
      hp_point: number;
      spd_point: number;
    },
  ): Promise<unknown> {
    return this.send(`/owned-heroes/${ownedHeroId}/allocate`, {
      accountId,
      atk: points.atk_point,
      critRate: points.crit_rate_point,
      def: points.def_point,
      hp: points.hp_point,
      spd: points.spd_point,
    });
  }

  async challenge(accountId: number, competitorId: number): Promise<unknown> {
    return this.send('/challenges', { accountId, competitorId });
  }

  async history(accountId: number): Promise<unknown> {
    return this.ok(`/challenges?accountId=${accountId}`);
  }

  async leaderboard(page: number, limit: number): Promise<unknown> {
    return this.ok(`/leaderboard?page=${page}&limit=${limit}`);
  }

  async levelUpGem(
    accountId: number,
    type: string,
    level: number,
    spent: number,
  ): Promise<unknown> {
    return this.send('/gems/level-up', { accountId, level, spent, type });
  }

  private async ok(path: string): Promise<unknown> {
    const { body, status } = await this.request(path);
    if (status !== 200) {
      throw new Error(`Roster ${path} returned ${status}`);
    }
    return body;
  }

  private async send(
    path: string,
    body: Record<string, number | string>,
  ): Promise<unknown> {
    const response = await this.request(path, body);
    if (response.status === 200) {
      return response.body;
    }
    const payload = response.body as RefusalBody;
    if (payload?.error === 'second-hero') {
      throw new HttpException({ error: 'second-hero' }, HttpStatus.CONFLICT);
    }
    if (payload?.error === 'insufficient' || payload?.error === 'cap') {
      throw new HttpException(response.body, HttpStatus.CONFLICT);
    }
    if (payload?.error === 'missing') {
      throw new HttpException(response.body, HttpStatus.NOT_FOUND);
    }
    if (response.status === 403) {
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }
    if (response.status === 404) {
      throw new HttpException(
        payload?.message ?? 'Not found',
        HttpStatus.NOT_FOUND,
      );
    }
    if (payload?.error === 'version') {
      throw new HttpException(payload.message, HttpStatus.CONFLICT);
    }
    if (payload?.error === 'points' || payload?.error === 'gems') {
      throw new HttpException(response.body, HttpStatus.CONFLICT);
    }
    throw new Error(`Roster ${path} returned ${response.status}`);
  }

  private async request(
    path: string,
    body?: Record<string, number | string>,
  ): Promise<{ body: unknown; status: number }> {
    const response = await fetch(`${this.origin}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: internalHeaders(
        body ? { 'content-type': 'application/json' } : {},
      ),
      body: body ? JSON.stringify(body) : undefined,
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
