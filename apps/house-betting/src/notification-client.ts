import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationClient {
  private readonly origin = (
    process.env.NOTIFICATION_URL ?? 'http://127.0.0.1:3016'
  ).replace(/\/$/, '');

  async deliver(kind: string, payload: Record<string, unknown>): Promise<void> {
    const response = await fetch(`${this.origin}/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, ...payload }),
    });
    if (response.status !== 200) {
      throw new Error(`Notification /events returned ${response.status}`);
    }
  }
}
