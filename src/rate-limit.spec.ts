import { WindowLimiter } from './rate-limit';

describe('WindowLimiter', () => {
  it('allows the limit and refuses the next call in the same minute', () => {
    const limiter = new WindowLimiter(10);
    for (let i = 0; i < 10; i += 1) {
      expect(limiter.allow('10.0.0.1', 1_000)).toBe(true);
    }
    expect(limiter.allow('10.0.0.1', 1_000)).toBe(false);
    expect(limiter.allow('10.0.0.2', 1_000)).toBe(true);
  });

  it('opens a new window after a minute', () => {
    const limiter = new WindowLimiter(1, 60_000);
    expect(limiter.allow('10.0.0.1', 1_000)).toBe(true);
    expect(limiter.allow('10.0.0.1', 1_000)).toBe(false);
    expect(limiter.allow('10.0.0.1', 61_000)).toBe(true);
  });
});
