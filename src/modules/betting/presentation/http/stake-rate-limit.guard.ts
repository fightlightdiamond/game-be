import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

import { stakeRateLimit } from '../../../../rate-limit';

@Injectable()
export class StakeRateLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const accountId = request.user?.id;
    if (!stakeRateLimit.allow(String(accountId))) {
      throw new HttpException({ error: 'rate' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
