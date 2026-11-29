import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import { internalHeaders } from '../internal-call';

type SignedIn = {
  email: string;
  id: number;
  role: string;
};

type ErrorBody = {
  message?: string;
};

@Injectable()
export class AccountClient {
  private readonly origin = (
    process.env.ACCOUNT_URL ?? 'http://127.0.0.1:3015'
  ).replace(/\/$/, '');

  async register(email: string, password: string): Promise<unknown> {
    const response = await this.request('/register', { email, password });
    if (response.status === 200) {
      return response.body;
    }
    const payload = response.body as ErrorBody;
    if (payload?.message?.startsWith('Invalid email format:')) {
      throw new Error(payload.message);
    }
    throw new Error(`Account /register returned ${response.status}`);
  }

  async signIn(email: string, password: string): Promise<SignedIn> {
    const response = await this.request('/sign-in', { email, password });
    if (response.status === 200) {
      return response.body as SignedIn;
    }
    const payload = response.body as ErrorBody & { error?: string };
    if (payload?.error === 'unauthorized') {
      throw new Error('Account rejected the internal credential');
    }
    if (response.status === 404) {
      throw new HttpException(
        payload?.message ?? 'Invalid credentials',
        HttpStatus.NOT_FOUND,
      );
    }
    if (response.status === 401) {
      throw new HttpException(
        payload?.message ?? 'Password incorrect',
        HttpStatus.UNAUTHORIZED,
      );
    }
    throw new Error(`Account /sign-in returned ${response.status}`);
  }

  async profile(id: number): Promise<unknown> {
    const response = await this.request(`/accounts/${id}`);
    if (response.status === 200) {
      return response.body;
    }
    throw new Error(`Account /accounts/${id} returned ${response.status}`);
  }

  private async request(
    path: string,
    body?: { email: string; password: string },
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
