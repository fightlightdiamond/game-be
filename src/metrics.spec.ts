import { renderProcessUp } from './metrics';

describe('bff metrics', () => {
  it('emits process_up and no database or stake series', () => {
    const body = renderProcessUp();
    expect(body).toContain('# TYPE process_up gauge');
    expect(body).toContain('process_up 1\n');
    expect(body).not.toContain('database_up');
    expect(body).not.toContain('stake_');
  });
});
