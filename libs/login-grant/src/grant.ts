export const GRANT_AMOUNT = 100;

export type LoginGrantPorts = {
  claim(accountId: number, day: string): Promise<boolean>;
  credit(
    accountId: number,
    amount: number,
    idempotencyKey: string,
  ): Promise<void>;
  openIfMissing(accountId: number, idempotencyKey: string): Promise<void>;
  release(accountId: number, day: string): Promise<void>;
};

export async function runLoginGrant(
  ports: LoginGrantPorts,
  accountId: number,
  day: string,
): Promise<void> {
  const claimed = await ports.claim(accountId, day);
  if (!claimed) {
    return;
  }
  try {
    await ports.openIfMissing(accountId, `open:${accountId}`);
    await ports.credit(
      accountId,
      GRANT_AMOUNT,
      `login-grant:${accountId}:${day}`,
    );
  } catch (error) {
    await ports.release(accountId, day);
    throw error;
  }
}
