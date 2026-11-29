import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { SocketEmit } from './emit';

@WebSocketGateway({ cors: { origin: '*' } })
export class GameGateway {
  @WebSocketServer()
  server: Server;

  emit(message: SocketEmit): void {
    this.server?.to(message.room).emit(message.event, message.data);
  }

  @SubscribeMessage('joinRoom')
  async joinRoom(client: Socket, room: string): Promise<string> {
    await client.join(room);
    return room;
  }
}
