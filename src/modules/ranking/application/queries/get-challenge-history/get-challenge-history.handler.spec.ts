import { GetChallengeHistoryHandler } from './get-challenge-history.handler';
import { GetChallengeHistoryQuery } from './get-challenge-history.query';

describe('GetChallengeHistoryHandler', () => {
  it('returns no rows when the account has no owned hero', async () => {
    const challenges = { findByOwnedHeroId: jest.fn() };
    const ownedHeroes = { findByAccountId: () => Promise.resolve(null) };
    const handler = new GetChallengeHistoryHandler(
      challenges as never,
      ownedHeroes as never,
    );

    await expect(
      handler.execute(new GetChallengeHistoryQuery(4)),
    ).resolves.toEqual([]);
    expect(challenges.findByOwnedHeroId).not.toHaveBeenCalled();
  });

  it('loads rows by the owned-hero id', async () => {
    const rows = [{ id: 9 }];
    const challenges = {
      findByOwnedHeroId: jest.fn().mockResolvedValue(rows),
    };
    const ownedHeroes = {
      findByAccountId: () => Promise.resolve({ id: 12 }),
    };
    const handler = new GetChallengeHistoryHandler(
      challenges as never,
      ownedHeroes as never,
    );

    await expect(
      handler.execute(new GetChallengeHistoryQuery(4)),
    ).resolves.toBe(rows);
    expect(challenges.findByOwnedHeroId).toHaveBeenCalledWith(12);
  });
});
