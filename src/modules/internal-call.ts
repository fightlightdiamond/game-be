export const INTERNAL_HEADER = 'x-internal-token';
export const TRACE_HEADER = 'x-trace-id';

export function internalToken(): string {
  const configured = process.env.INTERNAL_TOKEN?.trim();
  return configured && configured.length > 0
    ? configured
    : 'bet-herox-internal';
}

export function newTraceId(): string {
  return `trace-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function internalHeaders(
  headers: Record<string, string> = {},
  traceId?: string | null,
): Record<string, string> {
  return {
    ...headers,
    [INTERNAL_HEADER]: internalToken(),
    ...(traceId ? { [TRACE_HEADER]: traceId } : {}),
  };
}
