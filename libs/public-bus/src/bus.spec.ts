import { parseRecord, rewardPayouts, routeDelivery } from './bus';

describe('public bus', () => {
  it('keeps an invalid record off the retry topic', () => {
    expect(routeDelivery(0, 'invalid')).toBe('dlq');
    expect(routeDelivery(0, 'retryable')).toBe('retry');
    expect(routeDelivery(4, 'retryable')).toBe('dlq');
  });

  it('reads the outbox id and the payout key from the record', () => {
    const record = parseRecord(
      Buffer.from(
        JSON.stringify({
          body: {
            matchId: 3,
            payouts: [{ accountId: 8, payout: 20, stakeAmount: 10 }],
          },
          kind: 'RewardsPaid',
          outboxId: 9,
          traceId: 'trace-reward-9',
        }),
      ),
    );
    expect(record?.outboxId).toBe(9);
    expect(record?.traceId).toBe('trace-reward-9');
    expect(rewardPayouts(record?.body ?? {})).toEqual([
      { accountId: 8, amount: 20, matchId: 3 },
    ]);
    expect(parseRecord(Buffer.from('not-json'))).toBeNull();
    expect(
      rewardPayouts({ matchId: 3, payouts: [{ accountId: 'x' }] }),
    ).toBeNull();
  });
});
