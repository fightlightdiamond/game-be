import { ExecutionContext, UnauthorizedException } from '@nestjs/common';

import { OptionalJwtGuard } from './jwt.guard';

function context(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization === undefined ? {} : { authorization },
      }),
    }),
  } as ExecutionContext;
}

describe('OptionalJwtGuard', () => {
  const guard = new OptionalJwtGuard();

  it('treats a missing header as anonymous', () => {
    expect(
      guard.handleRequest(new Error('no token'), false, null, context()),
    ).toBeNull();
  });

  it('rejects a header that does not validate', () => {
    expect(() =>
      guard.handleRequest(null, false, null, context('Bearer bad')),
    ).toThrow(UnauthorizedException);
  });

  it('returns the account when the token validates', () => {
    const user = { id: 7, email: 'a@b.c', role: 'user' };
    expect(guard.handleRequest(null, user, null, context('Bearer good'))).toBe(
      user,
    );
  });
});
