import { callBudget, parseDeadline, remainingMs } from './deadline';

describe('stake deadline', () => {
  it('keeps the remaining time and stops a call that cannot fit', () => {
    expect(remainingMs(2_000, 500)).toBe(1_500);
    expect(callBudget(2_000, 1_960)).toBeNull();
    expect(callBudget(2_000, 1_000)).toBe(1_000);
    expect(parseDeadline('2000')).toBe(2000);
    expect(parseDeadline('soon')).toBeNull();
  });
});
