import { Controller, Get } from '@nestjs/common';

import { SOCKET_CHANNELS, SocketChannel } from '@bet-herox/contracts';

@Controller('sockets')
export class SocketsController {
  @Get()
  channels(): SocketChannel[] {
    return [
      SOCKET_CHANNELS.betting,
      SOCKET_CHANNELS.matching,
      SOCKET_CHANNELS.reward,
    ];
  }
}
