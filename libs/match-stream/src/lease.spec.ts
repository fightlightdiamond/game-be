import { CLOCK_LEASE_MS, grantLease, LeaseRow } from './lease';

const free: LeaseRow = { holder: '', token: 0, until: 0 };

describe('clock lease', () => {
  it('issues the next token when the lease is free', () => {
    const grant = grantLease(free, 'clock-a', 1_000);

    expect(grant).toEqual({
      row: { holder: 'clock-a', token: 1, until: 1_000 + CLOCK_LEASE_MS },
      status: 'held',
      token: 1,
    });
  });

  it('renews the same token for the holder', () => {
    const held = grantLease(free, 'clock-a', 1_000);
    if (held.status !== 'held') {
      throw new Error('expected the lease');
    }
    const renewed = grantLease(held.row, 'clock-a', 2_000);

    expect(renewed.status).toBe('held');
    if (renewed.status !== 'held') {
      return;
    }
    expect(renewed.token).toBe(1);
    expect(renewed.row.until).toBe(2_000 + CLOCK_LEASE_MS);
  });

  it('keeps the lease from a second holder until it expires', () => {
    const held = grantLease(free, 'clock-a', 1_000);
    if (held.status !== 'held') {
      throw new Error('expected the lease');
    }
    expect(grantLease(held.row, 'clock-b', 2_000)).toEqual({
      status: 'waiting',
      until: held.row.until,
    });

    const next = grantLease(held.row, 'clock-b', held.row.until + 1);
    expect(next.status).toBe('held');
    if (next.status !== 'held') {
      return;
    }
    expect(next.token).toBe(2);
    expect(next.row.holder).toBe('clock-b');
  });
});
