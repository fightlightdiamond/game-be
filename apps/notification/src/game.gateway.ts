import {
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { SocketEmit } from './emit';
import { acceptRoom, corsOrigin, jwtHasUser, readToken } from './socket-auth';

@WebSocketGateway({ cors: { origin: corsOrigin() } })
export class GameGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  emit(message: SocketEmit): void {
    this.server?.to(message.room).emit(message.event, message.data);
  }

  handleConnection(client: Socket): void {
    const header = client.handshake.headers?.authorization;
    const authorization = Array.isArray(header) ? header[0] : header;
    const token = readToken(authorization, client.handshake.auth?.token);
    if (!jwtHasUser(token, process.env.JWT_SECRET ?? '')) {
      client.disconnect(true);
      return;
    }
    client.data.authenticated = true;
  }

  @SubscribeMessage('joinRoom')
  async joinRoom(client: Socket, room: string): Promise<string> {
    if (!client.data.authenticated) {
      client.disconnect(true);
      throw new WsException('unauthorized');
    }
    if (!acceptRoom(room)) {
      throw new WsException('room');
    }
    await client.join(room);
    return room;
  }
}
