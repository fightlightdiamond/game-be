import * as http from 'http';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WebSocket, WebSocketServer } from 'ws';

import { attachSocketProxy } from './socket-proxy';

@Module({})
class EmptyModule {}

describe('attachSocketProxy', () => {
  let upstreamServer: http.Server;
  let upstreamWss: WebSocketServer;
  let bffApp: NestExpressApplication;
  let bffPort: number;

  beforeAll(async () => {
    upstreamServer = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end(`upstream:${req.url}`);
    });
    upstreamWss = new WebSocketServer({ noServer: true });
    upstreamServer.on('upgrade', (req, socket, head) => {
      upstreamWss.handleUpgrade(req, socket, head, (ws) => {
        ws.on('message', (data) => {
          ws.send(`echo:${data.toString()}`);
        });
      });
    });

    await new Promise<void>((resolve) => {
      upstreamServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = upstreamServer.address() as { port: number };
    const upstreamOrigin = `http://127.0.0.1:${addr.port}`;

    const moduleRef = await Test.createTestingModule({
      imports: [EmptyModule],
    }).compile();
    bffApp = moduleRef.createNestApplication<NestExpressApplication>();
    bffApp.enableCors();
    bffApp.setGlobalPrefix('api');
    attachSocketProxy(bffApp, upstreamOrigin);
    await bffApp.listen(0, '127.0.0.1');
    const bffAddr = bffApp.getHttpServer().address() as { port: number };
    bffPort = bffAddr.port;
  });

  afterAll(async () => {
    await bffApp?.close();
    upstreamWss?.close();
    await new Promise<void>((resolve) => upstreamServer.close(() => resolve()));
  });

  it('proxies HTTP polling requests on /socket.io to notification', async () => {
    const response = await fetch(
      `http://127.0.0.1:${bffPort}/socket.io/?EIO=4&transport=polling`,
    );
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(
      'upstream:/socket.io/?EIO=4&transport=polling',
    );
  });

  it('proxies WebSocket upgrade on /socket.io to notification', async () => {
    const ws = new WebSocket(
      `ws://127.0.0.1:${bffPort}/socket.io/?EIO=4&transport=websocket`,
    );
    const reply = await new Promise<string>((resolve, reject) => {
      ws.on('open', () => ws.send('joinRoom:match'));
      ws.on('message', (data) => {
        ws.close();
        resolve(data.toString());
      });
      ws.on('error', reject);
    });
    expect(reply).toBe('echo:joinRoom:match');
  });
});
