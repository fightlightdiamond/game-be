import {
  CIRCUIT_FAILURES,
  CREDIT_CAP,
  CreditBusy,
  CreditPool,
  PROBE_AFTER_MS,
  STAKE_CAP,
  StakeBusy,
  StakePressure,
  StakeShed,
} from './pressure';

describe('stake pressure', () => {
  it('refuses the stake past the cap and keeps that wait out of the mean', () => {
    let now = 1_000;
    const pressure = new StakePressure(() => now);
    for (let i = 0; i < STAKE_CAP; i += 1) {
      pressure.admit();
    }
    expect(() => pressure.admit()).toThrow(StakeBusy);
    now = 1_100;
    pressure.finish('reached', 1_000);
    const meter = pressure.meter();
    expect(meter.inFlight).toBe(STAKE_CAP - 1);
    expect(meter.saturated).toBe(1);
    expect(meter.meanLatencyMs).toBe(100);
    expect(meter.l).toBeGreaterThan(0);
  });

  it('sheds new stakes after repeated transport failures', () => {
    let now = 5_000;
    const pressure = new StakePressure(() => now);
    for (let i = 0; i < CIRCUIT_FAILURES; i += 1) {
      pressure.admit();
      pressure.finish('transport', now);
    }
    expect(() => pressure.admit()).toThrow(StakeShed);
    now += PROBE_AFTER_MS;
    pressure.admit();
    pressure.finish('reached', now);
    pressure.admit();
    expect(pressure.meter().shed).toBe(1);
  });

  it('keeps reward credits in their own pool', () => {
    const credits = new CreditPool();
    for (let i = 0; i < CREDIT_CAP; i += 1) {
      credits.admit();
    }
    expect(() => credits.admit()).toThrow(CreditBusy);
    credits.finish();
    credits.admit();
    expect(credits.size()).toBe(CREDIT_CAP);
  });
});
