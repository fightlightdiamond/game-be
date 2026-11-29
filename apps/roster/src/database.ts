import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'roster';
export const database = serviceDatabase('bet_roster');
export const port = Number(process.env.ROSTER_PORT ?? 3014);
