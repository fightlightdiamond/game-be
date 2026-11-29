import {
  EtcdClock,
  encodeKey,
  newGrantTxn,
  QuorumUnavailable,
} from './etcd-clock';
import type { EtcdCaller } from './etcd-clock';

function kv(key: string, value: string, extra: Record<string, unknown> = {}) {
  return {
    key: encodeKey(key),
    modRevision: '4',
    value: encodeKey(value),
    ...extra,
  };
}

describe('etcd clock lease', () => {
  it('builds a compare-and-swap that increments the token', () => {
    expect(
      newGrantTxn({
        holder: 'clock-a',
        holderModRevision: null,
        leaseId: '99',
        token: 1,
        tokenModRevision: '0',
      }),
    ).toMatchObject({
      compare: [
        { createRevision: '0', target: 'CREATE' },
        { modRevision: '0', target: 'MOD' },
      ],
      success: [
        { requestPut: { lease: '99', value: encodeKey('clock-a') } },
        { requestPut: { value: encodeKey('1') } },
      ],
    });
  });

  it('grants token 1 and renews it for the same holder', async () => {
    const calls: string[] = [];
    const store = new Map<string, { lease?: string; value: string }>();
    const call: EtcdCaller = async (path, body) => {
      calls.push(path);
      if (path === '/v3/kv/range') {
        const key = Buffer.from(String(body.key), 'base64').toString('utf8');
        const found = store.get(key);
        return found
          ? {
              kvs: [
                kv(key, found.value, {
                  lease: found.lease ?? '0',
                  modRevision: '1',
                }),
              ],
            }
          : {};
      }
      if (path === '/v3/lease/grant') {
        return { ID: '55', TTL: '10' };
      }
      if (path === '/v3/lease/timetolive') {
        return { TTL: '9' };
      }
      if (path === '/v3/lease/keepalive') {
        return { result: { ID: body.ID, TTL: '10' } };
      }
      if (path === '/v3/kv/txn') {
        const puts = (
          body.success as Array<{
            requestPut: { key: string; lease?: string; value: string };
          }>
        ).map((op) => op.requestPut);
        for (const put of puts) {
          const key = Buffer.from(put.key, 'base64').toString('utf8');
          store.set(key, {
            lease: put.lease,
            value: Buffer.from(put.value, 'base64').toString('utf8'),
          });
        }
        return { succeeded: true };
      }
      throw new Error(path);
    };
    const clock = new EtcdClock(call, () => 1_000);

    const first = await clock.grant('clock-a');
    const second = await clock.grant('clock-a');

    expect(first).toMatchObject({ status: 'held', token: 1 });
    expect(second).toMatchObject({ status: 'held', token: 1 });
    expect(calls.filter((path) => path === '/v3/lease/grant')).toHaveLength(1);
    expect(calls).toContain('/v3/lease/keepalive');
    expect(store.get('clock/token')?.value).toBe('1');
  });

  it('waits while another holder has the lease', async () => {
    const call: EtcdCaller = async (path, body) => {
      if (path === '/v3/kv/range') {
        const key = Buffer.from(String(body.key), 'base64').toString('utf8');
        if (key === 'clock/token') {
          return { kvs: [kv('clock/token', '4')] };
        }
        return {
          kvs: [
            kv('clock/holder', 'clock-b', { lease: '7', modRevision: '3' }),
          ],
        };
      }
      if (path === '/v3/lease/timetolive') {
        return { TTL: '8' };
      }
      throw new Error(`unexpected ${path}`);
    };
    const clock = new EtcdClock(call, () => 5_000);

    await expect(clock.grant('clock-a')).resolves.toMatchObject({
      status: 'waiting',
    });
  });

  it('throws when every endpoint is unavailable and stores no token', async () => {
    const clock = new EtcdClock(async () => {
      throw new QuorumUnavailable();
    });

    await expect(clock.grant('clock-a')).rejects.toBeInstanceOf(
      QuorumUnavailable,
    );
  });
});
