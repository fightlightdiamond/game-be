export class StakeRed {
  private requests = 0;
  private errors = 0;
  private latencyMs = 0;
  private breaches = 0;
  readonly sloMs = 2000;

  record(latencyMs: number, failed: boolean, deadline: boolean): void {
    this.requests += 1;
    this.latencyMs += latencyMs;
    if (failed) {
      this.errors += 1;
    }
    if (failed && deadline) {
      this.breaches += 1;
    } else if (latencyMs > this.sloMs) {
      this.breaches += 1;
    }
  }

  totals(): {
    breaches: number;
    errors: number;
    latencyMsSum: number;
    requests: number;
  } {
    return {
      breaches: this.breaches,
      errors: this.errors,
      latencyMsSum: this.latencyMs,
      requests: this.requests,
    };
  }

  snapshot(): {
    breaches: number;
    errors: number;
    latencyMs: number;
    requests: number;
    sloMs: number;
  } {
    return {
      breaches: this.breaches,
      errors: this.errors,
      latencyMs:
        this.requests === 0 ? 0 : Math.round(this.latencyMs / this.requests),
      requests: this.requests,
      sloMs: this.sloMs,
    };
  }
}
