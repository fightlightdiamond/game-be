export const STAKE_CAP = 8;
export const CREDIT_CAP = 8;
export const CIRCUIT_FAILURES = 5;
export const PROBE_AFTER_MS = 2000;

export class StakeBusy extends Error {
  constructor() {
    super('Stake pool is full');
  }
}

export class StakeShed extends Error {
  constructor() {
    super('Stake circuit is open');
  }
}

export class CreditBusy extends Error {
  constructor() {
    super('Reward credit pool is full');
  }
}

export type StakeOutcome = 'local' | 'reached' | 'transport';

export type StakeMeter = {
  cap: number;
  inFlight: number;
  l: number;
  lambdaPerSec: number;
  meanLatencyMs: number;
  saturated: number;
  shed: number;
};

export class StakePressure {
  private failures = 0;
  private firstAt = 0;
  private inFlight = 0;
  private openUntil = 0;
  private probing = false;
  private saturatedCount = 0;
  private shedCount = 0;
  private steadyCount = 0;
  private steadyLatencyMs = 0;

  constructor(private readonly now: () => number = Date.now) {}

  admit(): void {
    const now = this.now();
    if (this.openUntil > now) {
      this.shedCount += 1;
      throw new StakeShed();
    }
    if (this.openUntil !== 0 && this.probing) {
      this.shedCount += 1;
      throw new StakeShed();
    }
    if (this.openUntil !== 0) {
      this.probing = true;
    }
    if (this.inFlight >= STAKE_CAP) {
      this.saturatedCount += 1;
      if (this.probing) {
        this.probing = false;
      }
      throw new StakeBusy();
    }
    this.inFlight += 1;
  }

  finish(outcome: StakeOutcome, startedAt: number): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    const now = this.now();
    if (outcome === 'transport') {
      this.noteTransport(now);
      return;
    }
    if (outcome === 'reached') {
      this.failures = 0;
      this.openUntil = 0;
      this.probing = false;
    }
    this.noteSteady(now - startedAt, now);
  }

  meter(): StakeMeter {
    const meanLatencyMs =
      this.steadyCount === 0 ? 0 : this.steadyLatencyMs / this.steadyCount;
    const elapsedSec =
      this.firstAt === 0
        ? 0
        : Math.max(0.001, (this.now() - this.firstAt) / 1000);
    const lambdaPerSec = elapsedSec === 0 ? 0 : this.steadyCount / elapsedSec;
    return {
      cap: STAKE_CAP,
      inFlight: this.inFlight,
      l: lambdaPerSec * (meanLatencyMs / 1000),
      lambdaPerSec,
      meanLatencyMs,
      saturated: this.saturatedCount,
      shed: this.shedCount,
    };
  }

  private noteTransport(now: number): void {
    this.probing = false;
    if (this.openUntil !== 0) {
      this.openUntil = now + PROBE_AFTER_MS;
      this.failures = 0;
      return;
    }
    this.failures += 1;
    if (this.failures >= CIRCUIT_FAILURES) {
      this.openUntil = now + PROBE_AFTER_MS;
      this.failures = 0;
    }
  }

  private noteSteady(latencyMs: number, now: number): void {
    if (this.firstAt === 0) {
      this.firstAt = now;
    }
    this.steadyCount += 1;
    this.steadyLatencyMs += Math.max(0, latencyMs);
  }
}

export class CreditPool {
  private inFlight = 0;

  admit(): void {
    if (this.inFlight >= CREDIT_CAP) {
      throw new CreditBusy();
    }
    this.inFlight += 1;
  }

  finish(): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
  }

  size(): number {
    return this.inFlight;
  }
}

export function outcomeOf(error: unknown): StakeOutcome {
  const phase = (error as { phase?: string }).phase;
  if (phase === 'before') {
    return 'local';
  }
  if (phase === 'aborted') {
    return 'transport';
  }
  if (phase === 'answered') {
    return 'reached';
  }
  const status = (error as { status?: number }).status;
  if (status === 503) {
    return 'transport';
  }
  const reason = (error as { reason?: string }).reason;
  if (reason === 'insufficient' || reason === 'missing') {
    return 'reached';
  }
  const name = (error as { name?: string }).name;
  if (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    name === 'TypeError' ||
    name === 'FetchError'
  ) {
    return 'transport';
  }
  if (typeof status === 'number') {
    return 'reached';
  }
  return 'local';
}
