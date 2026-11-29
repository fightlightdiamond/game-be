export const GEM_TYPES = [
  'HP',
  'ATK',
  'DEF',
  'CRIT_RATE',
  'CRIT_DMG',
  'SPD',
] as const;

export type GemType = typeof GEM_TYPES[number];

export function droppedType(roll: number, typeIndex: number): GemType | null {
  if (roll > 5) {
    return null;
  }
  return GEM_TYPES[typeIndex];
}

export function levelUpGem(
  available: number,
  spent: number,
  roll: number,
): { available: number; gained: boolean } {
  if (spent <= 0 || spent > available) {
    throw new Error('Not enough gems in storage');
  }
  const chance = (spent / 10) * 100;
  return { available: available - spent, gained: roll <= chance };
}

export function feeFor(currentLevel: number): number {
  return 2 ** (currentLevel + 1);
}

export function levelUpKey(ownedHeroId: number, currentLevel: number): string {
  return `level-up:${ownedHeroId}:${currentLevel}`;
}

export function levelUpRefundKey(
  ownedHeroId: number,
  currentLevel: number,
): string {
  return `level-up-refund:${ownedHeroId}:${currentLevel}`;
}

export function versionsHeld(
  read: { away: number; home: number },
  locked: { away: number; home: number },
): boolean {
  return read.home === locked.home && read.away === locked.away;
}

export function allocateStats(
  level: number,
  points: {
    atk: number;
    critRate: number;
    def: number;
    hp: number;
    spd: number;
  },
): {
  atk: number;
  critRate: number;
  def: number;
  hp: number;
  spd: number;
} {
  const total =
    points.atk + points.def + points.hp + points.spd + points.critRate;
  if (
    points.atk < 0 ||
    points.def < 0 ||
    points.hp < 0 ||
    points.spd < 0 ||
    points.critRate < 0
  ) {
    throw new Error('Skill points cannot be negative');
  }
  if (total > level) {
    throw new Error(
      `Skill point allocation exceeds level cap: requested ${total}, maximum allowed ${level}`,
    );
  }
  return {
    atk: 1000 * (1 + 0.01 * points.atk),
    critRate: 20 + Math.round(0.25 * points.critRate),
    def: Math.round(200 * (1 + 0.023 * points.def)),
    hp: 10000 * (1 + 0.0138 * points.hp),
    spd: 200 * (1 + 0.01 * points.spd),
  };
}
