import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

import { authRateLimit } from '../../../../rate-limit';

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const address = request.ip || request.socket?.remoteAddress || 'unknown';
    if (!authRateLimit.allow(String(address))) {
      throw new HttpException({ error: 'rate' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
