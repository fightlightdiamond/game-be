import { Controller, Get, Header } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { extraMetricSamples, renderMetrics } from './metrics';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async scrape(): Promise<string> {
    let databaseUp = 0;
    try {
      await this.dataSource.query('SELECT DATABASE() AS db');
      databaseUp = 1;
    } catch {
      databaseUp = 0;
    }
    return renderMetrics([
      {
        name: 'process_up',
        help: '1 when the process is serving',
        type: 'gauge',
        value: 1,
      },
      {
        name: 'database_up',
        help: '1 when SELECT DATABASE() succeeds',
        type: 'gauge',
        value: databaseUp,
      },
      ...extraMetricSamples(),
    ]);
  }
}
