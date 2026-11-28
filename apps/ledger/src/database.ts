import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'ledger';
export const database = serviceDatabase('bet_ledger');
export const port = Number(process.env.LEDGER_PORT ?? 3012);
