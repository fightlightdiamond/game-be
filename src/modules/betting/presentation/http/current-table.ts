export async function currentTable(
  match: unknown,
  accountId: number | null,
  readStake: (accountId: number, matchId: number) => Promise<unknown>,
): Promise<unknown> {
  if (match == null) {
    return null;
  }
  const view = match as Record<string, unknown>;
  if (accountId == null) {
    return { ...view, myStake: null };
  }
  const myStake = await readStake(accountId, Number(view.id));
  return { ...view, myStake };
}
