const GRANT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function calendarDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: GRANT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
