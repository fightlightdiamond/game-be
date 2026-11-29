import { Injectable, NestMiddleware } from '@nestjs/common';

import { INTERNAL_HEADER, internalToken } from './internal';

@Injectable()
export class InternalGuard implements NestMiddleware {
  use(
    req: {
      header: (name: string) => string | undefined;
      originalUrl?: string;
      path?: string;
      url?: string;
    },
    res: { status: (code: number) => { json: (body: unknown) => void } },
    next: () => void,
  ): void {
    const path = (req.originalUrl ?? req.url ?? req.path ?? '').split('?')[0];
    if (
      path === '/health' ||
      path === '/metrics' ||
      path.startsWith('/socket.io')
    ) {
      next();
      return;
    }
    if (req.header(INTERNAL_HEADER) !== internalToken()) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    next();
  }
}
