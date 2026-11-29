import {
  afterFailure,
  ceiling,
  classifyDeliveryFailure,
  DeliveryFailed,
  fullJitter,
  InvalidPayload,
  payloadIsValid,
} from './retry';

describe('outbox retry', () => {
  it('backs off by doubling up to 3 seconds', () => {
    expect(ceiling(1)).toBe(200);
    expect(ceiling(2)).toBe(400);
    expect(ceiling(3)).toBe(800);
    expect(ceiling(4)).toBe(1600);
    expect(ceiling(5)).toBe(3000);
    expect(fullJitter(4, () => 0)).toBe(0);
    expect(fullJitter(4, () => 0.999)).toBeLessThanOrEqual(1600);
  });

  it('quarantines an invalid payload and records a domain refusal', () => {
    expect(payloadIsValid('RewardsPaid', {})).toBe(false);
    expect(payloadIsValid('Nope', { matchId: 1 })).toBe(false);
    expect(classifyDeliveryFailure(new InvalidPayload())).toBe('invalid');
    expect(classifyDeliveryFailure(new DeliveryFailed(400))).toBe('invalid');
    expect(classifyDeliveryFailure({ reason: 'missing' })).toBe('refused');
    expect(afterFailure(0, 'invalid')).toEqual({ disposition: 'quarantined' });
    expect(afterFailure(0, 'refused')).toEqual({ disposition: 'refused' });
  });

  it('parks a retryable failure on the fifth attempt', () => {
    expect(afterFailure(3, 'retryable')).toEqual({
      attempts: 4,
      disposition: 'pending',
    });
    expect(afterFailure(4, 'retryable')).toEqual({
      attempts: 5,
      disposition: 'parked',
    });
  });
});
