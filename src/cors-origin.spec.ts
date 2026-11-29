import { corsOrigin } from './cors-origin';

describe('corsOrigin', () => {
  it('uses the configured origin', () => {
    expect(corsOrigin('http://127.0.0.1:5173')).toBe('http://127.0.0.1:5173');
  });

  it('allows only the Swagger origin when the variable is missing', () => {
    expect(corsOrigin(undefined)).toBe('http://127.0.0.1:3003');
    expect(corsOrigin('  ')).toBe('http://127.0.0.1:3003');
  });
});
