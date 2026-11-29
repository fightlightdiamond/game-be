import { currentTable } from './current-table';

const match = { id: 16, phase: 'Open', winnerId: 0 };

describe('currentTable', () => {
  it('returns the house null when no match is in play', async () => {
    const readStake = jest.fn();
    await expect(currentTable(null, 7, readStake)).resolves.toBeNull();
    expect(readStake).not.toHaveBeenCalled();
  });

  it('adds a null stake when the caller is anonymous', async () => {
    const readStake = jest.fn();
    await expect(currentTable(match, null, readStake)).resolves.toEqual({
      ...match,
      myStake: null,
    });
    expect(readStake).not.toHaveBeenCalled();
  });

  it('adds the stake house betting returned', async () => {
    const stake = { accountId: 7, amount: 10, heroId: 3, id: 0, matchId: 16 };
    const readStake = jest.fn().mockResolvedValue(stake);
    await expect(currentTable(match, 7, readStake)).resolves.toEqual({
      ...match,
      myStake: stake,
    });
    expect(readStake).toHaveBeenCalledWith(7, 16);
  });

  it('keeps a missing stake as null', async () => {
    const readStake = jest.fn().mockResolvedValue(null);
    await expect(currentTable(match, 7, readStake)).resolves.toEqual({
      ...match,
      myStake: null,
    });
  });

  it('fails the screen when the stake read fails', async () => {
    const readStake = jest.fn().mockRejectedValue(new Error('down'));
    await expect(currentTable(match, 7, readStake)).rejects.toThrow('down');
  });
});
