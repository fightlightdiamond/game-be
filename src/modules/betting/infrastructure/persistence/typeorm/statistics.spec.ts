import { assembleStatistics } from './statistics';

describe('assembleStatistics', () => {
  const heroes = [
    { id: 1, name: 'Hell' },
    { id: 2, name: 'Fenrir' },
  ];

  it('keeps a missing count null', () => {
    const rows = assembleStatistics(
      heroes,
      new Map([[1, 2]]),
      new Map([[1, 1]]),
    );

    expect(rows[0]).toEqual({
      id: 1,
      name: 'Hell',
      win: 2,
      lose: 1,
      percent: 2,
      total: 3,
    });
    expect(rows[1]).toEqual({
      id: 2,
      name: 'Fenrir',
      win: null,
      lose: null,
      percent: null,
      total: null,
    });
  });

  it('counts opponents of one hero and omits that hero', () => {
    const rows = assembleStatistics(
      heroes,
      new Map([[2, 4]]),
      new Map([[2, 0]]),
      1,
    );

    expect(rows).toEqual([
      {
        id: 2,
        name: 'Fenrir',
        win_num: 4,
        lose_num: 0,
        percent: null,
        total: 4,
      },
    ]);
  });
});
