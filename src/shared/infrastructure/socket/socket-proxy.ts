import * as http from 'http';
import type { Duplex } from 'stream';
import type { Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';

const SOCKET_IO_PATH = '/socket.io';

export function notificationOrigin(override?: string): URL {
  const raw = (
    override ??
    process.env.NOTIFICATION_URL ??
    'http://127.0.0.1:3016'
  ).replace(/\/$/, '');
  return new URL(raw);
}

/**
 * Proxies Socket.IO HTTP polling and WebSocket upgrade traffic from the BFF
 * edge (port 3003) to the notification service without emitting game events.
 */
export function attachSocketProxy(
  app: NestExpressApplication,
  targetOrigin?: string,
): void {
  const target = notificationOrigin(targetOrigin);

  app.use(SOCKET_IO_PATH, (req: Request, res: Response) => {
    proxyHttpRequest(req, res, target);
  });

  const server = app.getHttpServer() as http.Server;
  server.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith(SOCKET_IO_PATH)) {
      return;
    }
    proxyUpgradeRequest(req, socket, head, target);
  });
}

function proxyHttpRequest(req: Request, res: Response, target: URL): void {
  const proxyReq = http.request(
    {
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.originalUrl || req.url,
      headers: {
        ...req.headers,
        host: target.host,
      },
    },
    (proxyRes) => {
      res.statusCode = proxyRes.statusCode ?? 502;
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (value !== undefined && !res.hasHeader(key)) {
          res.setHeader(key, value);
        }
      }
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.statusCode = 502;
      res.end('Bad Gateway');
    } else {
      res.end();
    }
  });

  req.pipe(proxyReq);
}

function proxyUpgradeRequest(
  req: http.IncomingMessage,
  clientSocket: Duplex,
  head: Buffer,
  target: URL,
): void {
  const proxyReq = http.request({
    hostname: target.hostname,
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    method: req.method,
    path: req.url,
    headers: {
      ...req.headers,
      host: target.host,
    },
  });

  proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
    const status = proxyRes.statusCode ?? 101;
    const message = proxyRes.statusMessage ?? 'Switching Protocols';
    const lines = [`HTTP/1.1 ${status} ${message}`];
    for (const [key, value] of Object.entries(proxyRes.headers)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          lines.push(`${key}: ${item}`);
        }
      } else if (value !== undefined) {
        lines.push(`${key}: ${value}`);
      }
    }
    clientSocket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (proxyHead.length > 0) {
      clientSocket.write(proxyHead);
    }

    proxySocket.pipe(clientSocket);
    clientSocket.pipe(proxySocket);

    const closeBoth = () => {
      clientSocket.destroy();
      proxySocket.destroy();
    };
    clientSocket.on('error', closeBoth);
    proxySocket.on('error', closeBoth);
  });

  proxyReq.on('response', (proxyRes) => {
    clientSocket.write(
      `HTTP/1.1 ${proxyRes.statusCode ?? 502} ${
        proxyRes.statusMessage ?? 'Bad Gateway'
      }\r\n\r\n`,
    );
    clientSocket.destroy();
  });

  proxyReq.on('error', () => {
    clientSocket.destroy();
  });

  if (head.length > 0) {
    proxyReq.write(head);
  }
  proxyReq.end();
}
