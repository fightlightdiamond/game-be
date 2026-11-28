import { Controller, Get, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { SERVICE_NAME } from './service-name';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(SERVICE_NAME) private readonly serviceName: string,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  async ready(): Promise<{
    database: string;
    service: string;
    tables: string[];
  }> {
    const rows: Array<{ db: string }> = await this.dataSource.query(
      'SELECT DATABASE() AS db',
    );
    const tableRows: Array<Record<string, string>> =
      await this.dataSource.query('SHOW TABLES');
    return {
      database: rows[0].db,
      service: this.serviceName,
      tables: tableRows.map((row) => Object.values(row)[0]),
    };
  }
}
