import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import {
  InsufficientBalanceException,
  MissingBalanceException,
} from '../ledger/domain/insufficient-balance.exception';
import { StakeRefusedException } from '../betting/domain/exceptions/stake-refused.exception';

type RefusalBody = {
  accountId?: number;
  amount?: number;
  error?: string;
  message?: string;
};

@Injectable()
export class HouseBettingClient {
  private readonly origin = (
    process.env.HOUSE_BETTING_URL ?? 'http://127.0.0.1:3013'
  ).replace(/\/$/, '');

  async current(): Promise<unknown> {
    return this.ok('/matches/current');
  }

  async history(): Promise<unknown> {
    return this.ok('/matches/history');
  }

  async statistics(heroId?: number): Promise<unknown> {
    const query = heroId === undefined ? '' : `?heroId=${heroId}`;
    return this.ok(`/matches/statistics${query}`);
  }

  async stake(accountId: number, matchId: number): Promise<unknown> {
    return this.ok(`/stakes?accountId=${accountId}&matchId=${matchId}`);
  }

  async exists(matchId: number): Promise<boolean> {
    const { status } = await this.request(`/matches/id/${matchId}`);
    if (status === 200) {
      return true;
    }
    if (status === 404) {
      return false;
    }
    throw new Error(`House betting /matches/id/${matchId} returned ${status}`);
  }

  async placeStake(
    accountId: number,
    matchId: number,
    heroId: number,
    amount: number,
  ): Promise<unknown> {
    const deadline = Date.now() + 2000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    let response: Response;
    try {
      response = await fetch(`${this.origin}/stakes`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-deadline': String(deadline),
        },
        body: JSON.stringify({
          accountId,
          amount,
          heroId,
          matchId,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name === 'AbortError' || name === 'TimeoutError') {
        throw new HttpException(
          { error: 'deadline' },
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    let body: unknown = null;
    if (text.length > 0) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = text;
      }
    }
    const status = response.status;
    if (status === 200) {
      return body;
    }
    const payload = body as RefusalBody;
    if (status === 504 && payload?.error === 'deadline') {
      throw new HttpException(
        { error: 'deadline' },
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }
    if (
      status === 503 &&
      (payload?.error === 'busy' || payload?.error === 'shed')
    ) {
      throw new HttpException(
        { error: payload.error },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    if (payload?.error === 'refused') {
      throw new StakeRefusedException(payload.message ?? 'Stake refused');
    }
    if (payload?.error === 'insufficient') {
      throw new InsufficientBalanceException(
        Number(payload.accountId),
        Number(payload.amount),
      );
    }
    if (payload?.error === 'missing' && status === 404 && payload.accountId) {
      throw new MissingBalanceException(Number(payload.accountId));
    }
    if (status === 404) {
      throw new HttpException(
        payload?.message ?? `House match ${matchId} not found`,
        HttpStatus.NOT_FOUND,
      );
    }
    throw new Error(`House betting /stakes returned ${status}`);
  }

  private async ok(path: string): Promise<unknown> {
    const { body, status } = await this.request(path);
    if (status !== 200) {
      throw new Error(`House betting ${path} returned ${status}`);
    }
    return body;
  }

  private async request(
    path: string,
    body?: Record<string, number>,
  ): Promise<{ body: unknown; status: number }> {
    const response = await fetch(`${this.origin}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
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
