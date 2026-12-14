import type { Account } from '@/types';
import { buildAccountCurrencyMap, defaultAccountId, defaultToAccountId, getAccountCurrency } from './currencyUtils';

function makeAccount(id: number, currency: string, name = `Account ${id}`): Account {
  return {
    id,
    name,
    initial_balance: 0,
    currency,
    color: null,
    icon: null,
    account_type: 'cash',
    current_value: null,
    created_at: '2025-01-01T00:00:00.000Z',
  };
}

describe('getAccountCurrency', () => {
  it('returns the currency of the selected account', () => {
    // Given accounts in two different currencies
    const accounts = [makeAccount(1, 'AUD'), makeAccount(2, 'INR')];

    // When resolving the currency for the rupee account
    const result = getAccountCurrency(accounts, 2, 'AUD');

    // Then the account's own currency wins over the global default
    expect(result).toBe('INR');
  });

  it('falls back to the global default when no account is selected', () => {
    // Given a list of accounts but nothing selected yet
    const accounts = [makeAccount(1, 'INR')];

    // When resolving with a null account id
    // Then the global default is used
    expect(getAccountCurrency(accounts, null, 'AUD')).toBe('AUD');
    expect(getAccountCurrency(accounts, undefined, 'AUD')).toBe('AUD');
  });

  it('falls back to the global default when the account id is unknown', () => {
    // Given an id that matches no account (e.g. a deleted account)
    const accounts = [makeAccount(1, 'INR')];

    // When resolving that id
    const result = getAccountCurrency(accounts, 99, 'AUD');

    // Then the global default is used
    expect(result).toBe('AUD');
  });

  it('falls back to the global default when the account has no currency', () => {
    // Given a legacy account row with an empty currency
    const accounts = [makeAccount(1, '')];

    // When resolving it
    const result = getAccountCurrency(accounts, 1, 'AUD');

    // Then the global default fills the gap
    expect(result).toBe('AUD');
  });
});

describe('buildAccountCurrencyMap', () => {
  it('maps every account id to its own currency', () => {
    // Given a mixed-currency list of accounts
    const accounts = [makeAccount(1, 'AUD'), makeAccount(2, 'INR'), makeAccount(3, 'EUR')];

    // When building the lookup map
    const map = buildAccountCurrencyMap(accounts, 'USD');

    // Then each id resolves to its account's currency
    expect(map).toEqual({ 1: 'AUD', 2: 'INR', 3: 'EUR' });
  });

  it('uses the given fallback for accounts with no currency', () => {
    // Given one account missing a currency
    const accounts = [makeAccount(1, 'INR'), makeAccount(2, '')];

    // When building the map with a global default
    // Then only the empty one takes the fallback
    expect(buildAccountCurrencyMap(accounts, 'AUD')).toEqual({ 1: 'INR', 2: 'AUD' });

    // And an empty fallback is preserved verbatim (budget-crossing call site relies on this)
    expect(buildAccountCurrencyMap(accounts, '')).toEqual({ 1: 'INR', 2: '' });
  });

  it('returns an empty map when there are no accounts', () => {
    // Given no accounts at all
    // When building the map
    // Then it is empty
    expect(buildAccountCurrencyMap([], 'AUD')).toEqual({});
  });
});

describe('defaultAccountId', () => {
  it('picks the account filtered in the header when it exists', () => {
    // Given the header is filtered to account 3, which is not in the global currency
    const accounts = [makeAccount(1, 'AUD'), makeAccount(3, 'INR')];
    // Then that account is pre-selected
    expect(defaultAccountId(accounts, 'AUD', 3)).toBe(3);
  });

  it('ignores a filter pointing at a deleted account', () => {
    // Given the header was filtered to account 7, which has since been deleted
    const accounts = [makeAccount(1, 'INR'), makeAccount(2, 'AUD')];
    // Then the usual default is used instead of the missing account (#58)
    expect(defaultAccountId(accounts, 'AUD', 7)).toBe(2);
  });

  it('picks the first account in the global currency even when it is not first', () => {
    // Given a rupee account sorted ahead of two AUD accounts
    const accounts = [makeAccount(1, 'INR'), makeAccount(2, 'AUD'), makeAccount(3, 'AUD')];

    // When the global currency is AUD
    // Then the first AUD account is pre-selected
    expect(defaultAccountId(accounts, 'AUD')).toBe(2);
  });

  it('falls back to the first account when none is in the global currency', () => {
    // Given only rupee and euro accounts
    const accounts = [makeAccount(1, 'INR'), makeAccount(2, 'EUR')];

    // When the global currency is AUD
    // Then the first account is used
    expect(defaultAccountId(accounts, 'AUD')).toBe(1);
  });

  it('returns null when there are no accounts', () => {
    // Given no accounts
    // When resolving the default
    // Then nothing is selected
    expect(defaultAccountId([], 'AUD')).toBeNull();
  });
});

describe('defaultToAccountId', () => {
  it('prefers another account in the from account currency', () => {
    // Given an AUD source with a rupee account ahead of a second AUD account
    const accounts = [makeAccount(1, 'AUD'), makeAccount(2, 'INR'), makeAccount(3, 'AUD')];

    // When choosing the to account for a transfer from account 1
    // Then the same-currency account is chosen, so no cross-currency field appears
    expect(defaultToAccountId(accounts, 1)).toBe(3);
  });

  it('falls back to any other account when none shares the currency', () => {
    // Given an AUD source and only a rupee account besides it
    const accounts = [makeAccount(1, 'AUD'), makeAccount(2, 'INR')];

    // When choosing the to account
    // Then the rupee account is used rather than nothing
    expect(defaultToAccountId(accounts, 1)).toBe(2);
  });

  it('never returns the from account itself', () => {
    // Given a single account
    const accounts = [makeAccount(1, 'AUD')];

    // When choosing the to account
    // Then there is no to account
    expect(defaultToAccountId(accounts, 1)).toBeNull();
  });
});
