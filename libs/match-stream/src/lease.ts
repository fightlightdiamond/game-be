export const CLOCK_LEASE_MS = 10_000;

export type LeaseRow = {
  holder: string;
  token: number;
  until: number;
};

export type LeaseGrant =
  | { status: 'held'; row: LeaseRow; token: number }
  | { status: 'waiting'; until: number };

export class LeaseHeld extends Error {
  constructor(readonly until: number) {
    super('Clock lease is held');
  }
}

export function grantLease(
  row: LeaseRow,
  holder: string,
  now: number,
  ttl = CLOCK_LEASE_MS,
): LeaseGrant {
  if (row.until > now && row.holder !== holder) {
    return { status: 'waiting', until: row.until };
  }
  if (row.until > now) {
    const until = now + ttl;
    return {
      row: { holder: row.holder, token: row.token, until },
      status: 'held',
      token: row.token,
    };
  }
  const token = row.token + 1;
  const until = now + ttl;
  return {
    row: { holder, token, until },
    status: 'held',
    token,
  };
}
