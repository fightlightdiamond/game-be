import { assembleStatistics, statisticsFromOpened } from './statistics';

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
      lose: 1,
      name: 'Hell',
      percent: 2,
      total: 3,
      win: 2,
    });
    expect(rows[1]).toEqual({
      id: 2,
      lose: null,
      name: 'Fenrir',
      percent: null,
      total: null,
      win: null,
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
        lose_num: 0,
        name: 'Fenrir',
        percent: null,
        total: 4,
        win_num: 4,
      },
    ]);
  });
});

describe('statisticsFromOpened', () => {
  it('uses the fighter name frozen at open', () => {
    const rows = statisticsFromOpened([
      {
        fighters: [
          { id: 9, name: 'Hell' },
          { id: 4, name: 'Fenrir' },
        ],
        loserId: 4,
        winnerId: 9,
      },
    ]);

    expect(rows).toEqual([
      { id: 9, lose: null, name: 'Hell', percent: null, total: null, win: 1 },
      {
        id: 4,
        lose: 1,
        name: 'Fenrir',
        percent: null,
        total: null,
        win: null,
      },
    ]);
  });
});
