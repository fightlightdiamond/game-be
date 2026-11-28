import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'catalog';
export const database = serviceDatabase('bet_catalog');
export const port = Number(process.env.CATALOG_PORT ?? 3011);
