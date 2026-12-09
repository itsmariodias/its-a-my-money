import type { Account } from '@/types';

/** Currency of the given account, falling back to the global default when unresolved. */
export function getAccountCurrency(
  accounts: Account[],
  accountId: number | null | undefined,
  fallback: string,
): string {
  if (accountId == null) return fallback;
  return accounts.find((a) => a.id === accountId)?.currency || fallback;
}

/** accountId -> currency map, for row components that render many accounts' amounts. */
export function buildAccountCurrencyMap(
  accounts: Account[],
  fallback: string,
): Record<number, string> {
  const map: Record<number, string> = {};
  for (const a of accounts) map[a.id] = a.currency || fallback;
  return map;
}

/** Account an entry sheet pre-selects: the first in the given currency, else the first; null when there are none. */
export function defaultAccountId(accounts: Account[], currency: string): number | null {
  return (accounts.find((a) => a.currency === currency) ?? accounts[0])?.id ?? null;
}

/** Other side of a transfer: another account in the from account's currency, else any other account. */
export function defaultCounterpartyId(accounts: Account[], fromId: number | null): number | null {
  const others = accounts.filter((a) => a.id !== fromId);
  const fromCurrency = accounts.find((a) => a.id === fromId)?.currency;
  return (others.find((a) => a.currency === fromCurrency) ?? others[0])?.id ?? null;
}
