import { createHmac } from 'crypto';

import { acceptRoom, corsOrigin, jwtHasUser, readToken } from './socket-auth';

function sign(payload: Record<string, unknown>, secret: string): string {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const body = encode(payload);
  const signature = createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

function encode(value: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(value))
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

describe('socket auth', () => {
  const secret = 'jwtsecret@123';

  it('accepts a bearer token or the handshake auth token', () => {
    expect(readToken('Bearer abc', undefined)).toBe('abc');
    expect(readToken(undefined, 'from-auth')).toBe('from-auth');
    expect(readToken(undefined, undefined)).toBeUndefined();
  });

  it('accepts only the match and all rooms', () => {
    expect(acceptRoom('match')).toBe(true);
    expect(acceptRoom('all')).toBe(true);
    expect(acceptRoom('private')).toBe(false);
  });

  it('accepts a signed token that carries user and rejects the rest', () => {
    const token = sign(
      { user: { id: 1, email: 'a@b.co', role: 'user' } },
      secret,
    );
    expect(jwtHasUser(token, secret)).toBe(true);
    expect(jwtHasUser(token, 'other-secret')).toBe(false);
    expect(jwtHasUser(undefined, secret)).toBe(false);
    expect(jwtHasUser(sign({ exp: 1, user: { id: 1 } }, secret), secret)).toBe(
      false,
    );
  });

  it('uses the Swagger origin when CORS_ORIGIN is missing', () => {
    expect(corsOrigin(undefined)).toBe('http://127.0.0.1:3003');
  });
});
