import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'account';
export const database = serviceDatabase('bet_account');
export const port = Number(process.env.ACCOUNT_PORT ?? 3015);
