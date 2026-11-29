import { createHmac, timingSafeEqual } from 'crypto';

export function corsOrigin(
  env: string | undefined = process.env.CORS_ORIGIN,
): string {
  const value = env?.trim();
  return value ? value : 'http://127.0.0.1:3003';
}

export function readToken(
  authorization: string | undefined,
  authToken: unknown,
): string | undefined {
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.trim();
  }
  if (
    typeof authorization === 'string' &&
    authorization.startsWith('Bearer ')
  ) {
    const token = authorization.slice('Bearer '.length).trim();
    return token.length > 0 ? token : undefined;
  }
  return undefined;
}

export function acceptRoom(room: string): boolean {
  return room === 'match' || room === 'all';
}

function decode(segment: string): Buffer {
  const padded = segment + '='.repeat((4 - (segment.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

export function jwtHasUser(token: string | undefined, secret: string): boolean {
  if (!token || !secret) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }
  const [headerPart, payloadPart, signaturePart] = parts;
  let header: { alg?: string };
  let payload: { exp?: number; user?: unknown };
  try {
    header = JSON.parse(decode(headerPart).toString('utf8'));
    payload = JSON.parse(decode(payloadPart).toString('utf8'));
  } catch {
    return false;
  }
  if (header.alg !== 'HS256' || !payload.user) {
    return false;
  }
  const expected = createHmac('sha256', secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const given = decode(signaturePart);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return false;
  }
  if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
    return false;
  }
  return true;
}
