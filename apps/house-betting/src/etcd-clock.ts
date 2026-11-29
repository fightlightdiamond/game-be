import {
  CLOCK_LEASE_MS,
  grantLease,
} from '../../../libs/match-stream/src/lease';
import type { LeaseGrant } from '../../../libs/match-stream/src/lease';

const HOLDER_KEY = 'clock/holder';
const TOKEN_KEY = 'clock/token';
const LEASE_SECONDS = CLOCK_LEASE_MS / 1000;

export class QuorumUnavailable extends Error {
  constructor() {
    super('Clock quorum is unavailable');
    this.name = 'QuorumUnavailable';
  }
}

export function etcdEndpoints(): string[] {
  const configured = process.env.ETCD_ENDPOINTS;
  const raw =
    configured && configured.trim().length > 0
      ? configured
      : 'http://127.0.0.1:2379,http://127.0.0.1:2479,http://127.0.0.1:2579,http://127.0.0.1:2679,http://127.0.0.1:2779';
  return raw
    .split(',')
    .map((endpoint) => endpoint.trim().replace(/\/$/, ''))
    .filter((endpoint) => endpoint.length > 0);
}

export function encodeKey(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64');
}

export function decodeKey(value: string | undefined): string {
  if (!value) {
    return '';
  }
  return Buffer.from(value, 'base64').toString('utf8');
}

type Compare =
  | {
      createRevision: string;
      key: string;
      result: 'EQUAL';
      target: 'CREATE';
    }
  | {
      key: string;
      modRevision: string;
      result: 'EQUAL';
      target: 'MOD';
    };

export function newGrantTxn(input: {
  holder: string;
  holderModRevision: string | null;
  leaseId: string;
  token: number;
  tokenModRevision: string;
}): {
  compare: Compare[];
  success: Array<{
    requestPut: { key: string; lease?: string; value: string };
  }>;
} {
  const holderCompare: Compare =
    input.holderModRevision === null
      ? {
          createRevision: '0',
          key: encodeKey(HOLDER_KEY),
          result: 'EQUAL',
          target: 'CREATE',
        }
      : {
          key: encodeKey(HOLDER_KEY),
          modRevision: input.holderModRevision,
          result: 'EQUAL',
          target: 'MOD',
        };
  return {
    compare: [
      holderCompare,
      {
        key: encodeKey(TOKEN_KEY),
        modRevision: input.tokenModRevision,
        result: 'EQUAL',
        target: 'MOD',
      },
    ],
    success: [
      {
        requestPut: {
          key: encodeKey(HOLDER_KEY),
          lease: input.leaseId,
          value: encodeKey(input.holder),
        },
      },
      {
        requestPut: {
          key: encodeKey(TOKEN_KEY),
          value: encodeKey(String(input.token)),
        },
      },
    ],
  };
}

type Kv = Record<string, unknown>;

export type EtcdCaller = (
  path: string,
  body: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

type Observed = {
  holder: string;
  holderLease: string;
  holderModRevision: string | null;
  token: number;
  tokenModRevision: string;
  until: number;
};

export class EtcdClock {
  private heldFor: string | null = null;

  private leaseId: string | null = null;

  private token = 0;

  constructor(
    private readonly call: EtcdCaller,
    private readonly now: () => number = Date.now,
  ) {}

  static fromEndpoints(endpoints: string[] = etcdEndpoints()): EtcdClock {
    return new EtcdClock((path, body) => postEtcd(endpoints, path, body));
  }

  async grant(holder: string, attempt = 0): Promise<LeaseGrant> {
    if (attempt > 3) {
      throw new QuorumUnavailable();
    }
    if (this.leaseId && this.heldFor === holder) {
      const renewed = await this.tryRenew(holder);
      if (renewed) {
        return renewed;
      }
    }
    const observed = await this.observe();
    const decision = grantLease(
      {
        holder: observed.holder,
        token: observed.token,
        until: observed.until,
      },
      holder,
      this.now(),
    );
    if (decision.status !== 'held') {
      return decision;
    }
    if (
      decision.token === observed.token &&
      observed.holder === holder &&
      observed.holderLease !== '0'
    ) {
      await this.call('/v3/lease/keepalive', { ID: observed.holderLease });
      this.leaseId = observed.holderLease;
      this.heldFor = holder;
      this.token = decision.token;
      return decision;
    }
    const granted = await this.call('/v3/lease/grant', {
      TTL: String(LEASE_SECONDS),
    });
    const leaseId = stringField(granted, 'ID', 'id');
    const txn = await this.call(
      '/v3/kv/txn',
      newGrantTxn({
        holder,
        holderModRevision: observed.holderModRevision,
        leaseId,
        token: decision.token,
        tokenModRevision: observed.tokenModRevision,
      }) as unknown as Record<string, unknown>,
    );
    if (txn.succeeded !== true) {
      return this.grant(holder, attempt + 1);
    }
    this.leaseId = leaseId;
    this.heldFor = holder;
    this.token = decision.token;
    return decision;
  }

  async keys(): Promise<string[]> {
    const payload = await this.call('/v3/kv/range', {
      key: encodeKey('\u0000'),
      range_end: encodeKey('\u0000'),
    });
    const rows = Array.isArray(payload.kvs) ? payload.kvs : [];
    return rows.map((row) => decodeKey(stringField(row as Kv, 'key')));
  }

  private async tryRenew(holder: string): Promise<LeaseGrant | null> {
    try {
      await this.call('/v3/lease/keepalive', { ID: this.leaseId });
    } catch (error) {
      if (!(error instanceof QuorumUnavailable)) {
        this.leaseId = null;
        this.heldFor = null;
        return null;
      }
      throw error;
    }
    const now = this.now();
    return grantLease(
      { holder, token: this.token, until: now + CLOCK_LEASE_MS },
      holder,
      now,
    );
  }

  private async observe(): Promise<Observed> {
    const holderKv = await this.one(HOLDER_KEY);
    const tokenKv = await this.one(TOKEN_KEY);
    let until = 0;
    let holderLease = '0';
    if (holderKv) {
      holderLease = stringField(holderKv, 'lease') || '0';
      if (holderLease !== '0') {
        const ttl = await this.call('/v3/lease/timetolive', {
          ID: holderLease,
        });
        const seconds = Number(stringField(ttl, 'TTL', 'ttl'));
        if (Number.isFinite(seconds) && seconds > 0) {
          until = this.now() + seconds * 1000;
        }
      }
    }
    const tokenText = tokenKv ? decodeKey(stringField(tokenKv, 'value')) : '0';
    const token = Number(tokenText);
    return {
      holder: holderKv ? decodeKey(stringField(holderKv, 'value')) : '',
      holderLease,
      holderModRevision: holderKv
        ? stringField(holderKv, 'modRevision', 'mod_revision') || '0'
        : null,
      token: Number.isInteger(token) ? token : 0,
      tokenModRevision: tokenKv
        ? stringField(tokenKv, 'modRevision', 'mod_revision') || '0'
        : '0',
      until,
    };
  }

  private async one(key: string): Promise<Kv | null> {
    const payload = await this.call('/v3/kv/range', { key: encodeKey(key) });
    const rows = Array.isArray(payload.kvs) ? (payload.kvs as Kv[]) : [];
    return rows[0] ?? null;
  }
}

export async function postEtcd(
  endpoints: string[],
  path: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let lastError: unknown;
  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    try {
      const response = await fetch(`${endpoint}${path}`, {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
        signal: controller.signal,
      });
      const text = await response.text();
      const payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      if (payload.error || response.status >= 500 || !response.ok) {
        lastError = payload.error ?? response.status;
        continue;
      }
      return payload;
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }
  void lastError;
  throw new QuorumUnavailable();
}

function stringField(row: Kv, ...names: string[]): string {
  for (const name of names) {
    const value = row[name];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return '';
}
