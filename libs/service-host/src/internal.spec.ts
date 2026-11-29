import { internalToken, traceOf } from './internal';

describe('internal call', () => {
  const previous = process.env.INTERNAL_TOKEN;

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.INTERNAL_TOKEN;
    } else {
      process.env.INTERNAL_TOKEN = previous;
    }
  });

  it('uses the configured credential and a trace id of the allowed shape', () => {
    process.env.INTERNAL_TOKEN = ' desk-token ';
    expect(internalToken()).toBe('desk-token');
    expect(traceOf('trace-stake-1')).toBe('trace-stake-1');
    expect(traceOf('short')).toBeNull();
    expect(traceOf('has space!!')).toBeNull();
  });
});
