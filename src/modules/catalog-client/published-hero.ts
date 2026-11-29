/** Payload of `PublishedHero` in `libs/contracts`. Kept here so the monolith build stays under `src`. */
export type PublishedHero = {
  id: number;
  name: string;
  element: string;
  position: string;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  critDmg: number;
  dodge: number;
  effectResistance: number;
  intrinsicStatus: number;
};
