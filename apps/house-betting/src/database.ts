import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'house-betting';
export const database = serviceDatabase('bet_house_betting');
export const port = Number(process.env.HOUSE_BETTING_PORT ?? 3013);
