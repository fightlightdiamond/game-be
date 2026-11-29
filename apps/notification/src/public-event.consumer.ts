import { Injectable } from '@nestjs/common';

import { acceptDelivery, Delivery } from './emit';
import { EmittedStore } from './emitted-store';
import { GameGateway } from './game.gateway';

@Injectable()
export class PublicEventConsumer {
  constructor(
    private readonly emitted: EmittedStore,
    private readonly sockets: GameGateway,
  ) {}

  async consume(message: Delivery): Promise<{ emitted: boolean }> {
    const first = await this.emitted.claim(message.kind, message.matchId);
    const socket = acceptDelivery(!first, message);
    if (!socket) {
      return { emitted: false };
    }
    this.sockets.emit(socket);
    return { emitted: true };
  }
}
