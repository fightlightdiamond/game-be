import { StakeRed } from './stake-red';

describe('stake red totals', () => {
  it('keeps the rounded mean on the snapshot and the raw sum for metrics', () => {
    const red = new StakeRed();
    red.record(100, true, false);
    red.record(2500, false, false);
    expect(red.snapshot()).toEqual({
      breaches: 1,
      errors: 1,
      latencyMs: 1300,
      requests: 2,
      sloMs: 2000,
    });
    expect(red.totals()).toEqual({
      breaches: 1,
      errors: 1,
      latencyMsSum: 2600,
      requests: 2,
    });
  });
});
