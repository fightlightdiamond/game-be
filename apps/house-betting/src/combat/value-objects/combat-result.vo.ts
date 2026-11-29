import { Turn } from './turn';

/**
 * Immutable result of a CombatEngine simulation.
 * No NestJS decorators — pure TypeScript.
 */
export class CombatResult {
  constructor(
    public readonly winnerId: number,
    public readonly loserId: number,
    public readonly turns: Turn[],
    public readonly turnNumber: number,
  ) {}
}
