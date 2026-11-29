import { Injectable } from '@nestjs/common';

import type { RewardsPaid } from '@bet-herox/contracts';

@Injectable()
export class RosterClient {
  private readonly origin = (
    process.env.ROSTER_URL ?? 'http://127.0.0.1:3014'
  ).replace(/\/$/, '');

  async rewardsPaid(event: RewardsPaid): Promise<void> {
    const response = await fetch(`${this.origin}/rewards-paid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
    });
    if (response.status !== 200) {
      throw new Error(`Roster /rewards-paid returned ${response.status}`);
    }
  }
}
