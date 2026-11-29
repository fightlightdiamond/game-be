import { acceptDelivery, toSocket } from './emit';

const opened = {
  fighters: [{ element: 'fire', id: 1, name: 'Hell', position: 'back' }],
  kind: 'BettingOpened' as const,
  matchId: 9,
  openedAt: '2026-11-29T00:00:00.000Z',
};

describe('notification emit', () => {
  it('keeps the three socket names and hides the winner at open', () => {
    const betting = toSocket(opened);
    const matching = toSocket({
      kind: 'FightRevealed',
      matchId: 9,
      phase: 'Revealed',
      turns: [],
      winnerId: 1,
    });
    const reward = toSocket({
      kind: 'RewardsPaid',
      matchId: 9,
      payouts: [{ accountId: 4, payout: 20, stakeAmount: 10 }],
    });

    expect(betting).toMatchObject({ event: 'betting', room: 'match' });
    expect(matching).toMatchObject({ event: 'matching', room: 'match' });
    expect(reward).toMatchObject({ event: 'reward', room: 'all' });
    expect(Object.keys(betting.data)).not.toContain('winnerId');
    expect(Object.keys(betting.data)).not.toContain('turns');
  });

  it('emits once for a recorded event', () => {
    expect(acceptDelivery(false, opened)?.event).toBe('betting');
    expect(acceptDelivery(true, opened)).toBeNull();
  });
});
