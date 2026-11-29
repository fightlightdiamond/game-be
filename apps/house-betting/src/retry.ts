export const MAX_ATTEMPTS = 5;
export const BASE_DELAY_MS = 200;
export const MAX_DELAY_MS = 3000;
export const ATTEMPT_TIMEOUT_MS = 1000;

export function attemptSignal(): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  timer.unref();
  return controller.signal;
}

export class DeliveryFailed extends Error {
  constructor(readonly status: number) {
    super(`Delivery returned ${status}`);
  }
}

export class InvalidPayload extends Error {
  constructor() {
    super('Outbox payload is invalid');
  }
}

export type FailureClass = 'invalid' | 'refused' | 'retryable';

export function ceiling(retryNumber: number): number {
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (retryNumber - 1));
}

export function fullJitter(retryNumber: number, random: () => number): number {
  return Math.floor(random() * (ceiling(retryNumber) + 1));
}

export function payloadIsValid(
  kind: string,
  payload: Record<string, unknown>,
): boolean {
  const matchId = Number(payload.matchId);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return false;
  }
  if (kind === 'BettingOpened') {
    return (
      Array.isArray(payload.fighters) && typeof payload.openedAt === 'string'
    );
  }
  if (kind === 'FightRevealed') {
    const winnerId = Number(payload.winnerId);
    return (
      Number.isInteger(winnerId) && winnerId > 0 && Array.isArray(payload.turns)
    );
  }
  if (kind === 'RewardsPaid') {
    return Array.isArray(payload.payouts);
  }
  return false;
}

export function classifyDeliveryFailure(error: unknown): FailureClass {
  if (
    error instanceof InvalidPayload ||
    (error instanceof DeliveryFailed && error.status === 400)
  ) {
    return 'invalid';
  }
  if (isRefusal(error)) {
    return 'refused';
  }
  if (
    error instanceof DeliveryFailed &&
    (error.status === 404 || error.status === 409)
  ) {
    return 'refused';
  }
  return 'retryable';
}

export function afterFailure(
  attemptsSoFar: number,
  failure: FailureClass,
):
  | { disposition: 'parked'; attempts: number }
  | { disposition: 'pending'; attempts: number }
  | { disposition: 'quarantined' }
  | { disposition: 'refused' } {
  if (failure === 'invalid') {
    return { disposition: 'quarantined' };
  }
  if (failure === 'refused') {
    return { disposition: 'refused' };
  }
  const attempts = attemptsSoFar + 1;
  if (attempts >= MAX_ATTEMPTS) {
    return { attempts, disposition: 'parked' };
  }
  return { attempts, disposition: 'pending' };
}

function isRefusal(error: unknown): boolean {
  const reason = (error as { reason?: string }).reason;
  return reason === 'missing' || reason === 'insufficient';
}
