export function corsOrigin(
  env: string | undefined = process.env.CORS_ORIGIN,
): string {
  const value = env?.trim();
  return value ? value : 'http://127.0.0.1:3003';
}
