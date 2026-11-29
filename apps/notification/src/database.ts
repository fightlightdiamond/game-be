import { serviceDatabase } from '@bet-herox/service-host';

export const serviceName = 'notification';
export const database = serviceDatabase('bet_notification');
export const port = Number(process.env.NOTIFICATION_PORT ?? 3016);
