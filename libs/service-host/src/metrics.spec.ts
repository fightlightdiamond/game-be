import { InternalGuard } from './internal.guard';
import {
  extraMetricSamples,
  renderMetrics,
  setExtraMetricSamples,
} from './metrics';
import { MetricsController } from './metrics.controller';

describe('metrics', () => {
  afterEach(() => {
    setExtraMetricSamples(() => []);
  });

  it('renders gauges and counters as Prometheus text', () => {
    const body = renderMetrics([
      {
        name: 'process_up',
        help: '1 when the process is serving',
        type: 'gauge',
        value: 1,
      },
      {
        name: 'stake_requests_total',
        help: 'Stake requests',
        type: 'counter',
        value: 4,
      },
    ]);
    expect(body).toContain('# TYPE process_up gauge');
    expect(body).toContain('process_up 1\n');
    expect(body).toContain('# TYPE stake_requests_total counter');
    expect(body).toContain('stake_requests_total 4\n');
  });

  it('reports database_up 0 when the database query throws and still returns the body', async () => {
    const controller = new MetricsController({
      query: () => Promise.reject(new Error('down')),
    } as never);
    const body = await controller.scrape();
    expect(body).toContain('process_up 1\n');
    expect(body).toContain('database_up 0\n');
    expect(body).not.toContain('SHOW TABLES');
  });

  it('reports database_up 1 and appends extra samples', async () => {
    setExtraMetricSamples(() => [
      {
        name: 'stake_latency_ms_sum',
        help: 'Sum of stake latency in milliseconds',
        type: 'counter',
        value: 50,
      },
    ]);
    const controller = new MetricsController({
      query: () => Promise.resolve([{ db: 'bet_house_betting' }]),
    } as never);
    const body = await controller.scrape();
    expect(body).toContain('database_up 1\n');
    expect(body).not.toContain('bet_house_betting');
    expect(body).toContain('stake_latency_ms_sum 50\n');
    expect(extraMetricSamples()).toHaveLength(1);
  });

  it('allows /metrics and /health without the internal token', () => {
    expect(pass('/metrics')).toEqual({ status: 0, nexted: true });
    expect(pass('/health')).toEqual({ status: 0, nexted: true });
    expect(pass('/stakes/red')).toEqual({ status: 401, nexted: false });
    expect(pass('/stakes/red', 'bet-herox-internal').nexted).toBe(true);
  });
});

function pass(
  path: string,
  token?: string,
): { status: number; nexted: boolean } {
  const guard = new InternalGuard();
  let status = 0;
  let nexted = false;
  guard.use(
    {
      header: () => token,
      originalUrl: path,
    },
    {
      status: (code: number) => {
        status = code;
        return { json: () => undefined };
      },
    },
    () => {
      nexted = true;
    },
  );
  return { status, nexted };
}
