import type { BettingOpened } from './public-events';

type Has<T, K extends string> = K extends keyof T ? true : false;

describe('public BettingOpened', () => {
  it('has no winner and no turn log', () => {
    const winner: Has<BettingOpened, 'winnerId'> = false;
    const turns: Has<BettingOpened, 'turns'> = false;
    const opened: BettingOpened = {
      fighters: [],
      matchId: 1,
      openedAt: '2026-11-29T00:00:00.000Z',
    };

    expect(winner).toBe(false);
    expect(turns).toBe(false);
    expect(Object.keys(opened).sort()).toEqual([
      'fighters',
      'matchId',
      'openedAt',
    ]);
  });
});
