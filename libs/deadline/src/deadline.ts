export const DEADLINE_HEADER = 'x-deadline';
export const CLIENT_BUDGET_MS = 2000;
export const MIN_CALL_MS = 50;

export class DeadlineExceeded extends Error {
  constructor(readonly phase: 'aborted' | 'answered' | 'before' = 'before') {
    super('Deadline exceeded');
  }
}

export function parseDeadline(value: string | undefined): number | null {
  if (value === undefined || value.length === 0) {
    return null;
  }
  const deadline = Number(value);
  if (!Number.isInteger(deadline)) {
    return null;
  }
  return deadline;
}

export function remainingMs(deadline: number, now = Date.now()): number {
  return deadline - now;
}

export function callBudget(deadline: number, now = Date.now()): number | null {
  const remaining = remainingMs(deadline, now);
  if (remaining < MIN_CALL_MS) {
    return null;
  }
  return remaining;
}
