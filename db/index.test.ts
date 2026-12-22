import { useAccountsDb, useBudgetsDb, useCategoriesDb, useGoalsDb, useImportDb, useRecurringDb, useResetDb, useSettingsDb, useTransactionsDb, useTransfersDb, type ExportData } from '@/db';
import { getMockDb } from '../__mocks__/expo-sqlite';
import { PREFERENCE_KEYS } from '@/features/settings/useSettingsStore';

const mockDb = getMockDb();

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useAccountsDb', () => {
  const db = useAccountsDb();

  it('should pass 7 parameters for account insert (including type and current value)', async () => {
    // Given a mocked SQLite context
    // When insert is called with a full cash account
    await db.insert({
      name: 'Bank', initial_balance: 1000, currency: 'USD', color: '#fff', icon: 'bank',
      account_type: 'cash', current_value: null,
    });
    // Then runAsync should receive INSERT SQL with 7 positional params (defaults 'cash' + null)
    expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO accounts');
    expect(params).toHaveLength(7);
    expect(params).toEqual(['Bank', 1000, 'USD', '#fff', 'bank', 'cash', null]);
  });

  it('should pass investment account type and current value on insert', async () => {
    await db.insert({
      name: 'Stocks', initial_balance: 5000, currency: 'USD', color: null, icon: null,
      account_type: 'investment', current_value: 6200,
    });
    const [, ...params] = mockDb.runAsync.mock.calls[0];
    expect(params).toEqual(['Stocks', 5000, 'USD', null, null, 'investment', 6200]);
  });

  it('should pass id as last parameter for account update', async () => {
    // Given a mocked SQLite context
    // When update is called with id 1
    await db.update(1, {
      name: 'Bank', initial_balance: 500, currency: 'EUR', color: null, icon: null,
      account_type: 'cash', current_value: null,
    });
    // Then runAsync should receive 8 params with id last
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE accounts');
    expect(params).toHaveLength(8);
    expect(params[7]).toBe(1);
  });

  it('should pass the correct id for delete', async () => {
    // Given a mocked SQLite context
    // When remove is called with id 42
    await db.remove(42);
    // Then runAsync should be called with DELETE and id 42
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('DELETE FROM accounts');
    expect(params).toEqual([42]);
  });
});

describe('useTransactionsDb', () => {
  const db = useTransactionsDb();

  it('should pass 6 parameters for transaction insert', async () => {
    // Given a mocked SQLite context
    // When insert is called
    await db.insert({ amount: 50, type: 'expense', category_id: 1, account_id: 1, note: 'lunch', date: '2026-03-21', recurring_transaction_id: null });
    // Then runAsync should receive 7 params
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO transactions');
    expect(params).toHaveLength(7);
    expect(params).toEqual([50, 'expense', 1, 1, 'lunch', '2026-03-21', null]);
  });

  it('should pass 7 parameters for transaction update', async () => {
    // Given a mocked SQLite context
    // When update is called with id 5
    await db.update(5, { amount: 75, type: 'income', category_id: 2, account_id: 1, note: null, date: '2026-03-21' });
    // Then runAsync should receive 7 params (6 fields + id)
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE transactions');
    expect(params).toHaveLength(7);
    expect(params[6]).toBe(5);
  });

  const allocationCalls = () =>
    mockDb.runAsync.mock.calls.filter(([sql]: [string]) => sql.includes('goal_allocations'));

  it('writes nothing to goals when an income has no split', async () => {
    // Given an income saved without goal splits
    await db.insert({ amount: 1000, type: 'income', category_id: 2, account_id: 1, note: null, date: '2026-03-01', recurring_transaction_id: null });
    // Then goal_allocations is not touched
    expect(allocationCalls()).toHaveLength(0);
  });

  it('reserves an income split into each goal, linked to the transaction', async () => {
    // Given the insert returns transaction id 42
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1, lastInsertRowId: 42 });
    // When 1,000 income is saved with 300 to goal 1 and 200 to goal 2
    await db.insert(
      { amount: 1000, type: 'income', category_id: 2, account_id: 1, note: null, date: '2026-03-01', recurring_transaction_id: null },
      [{ goal_id: 1, amount: 300 }, { goal_id: 2, amount: 200 }],
    );
    // Then old splits are cleared and two positive allocations point at transaction 42
    const calls = allocationCalls();
    expect(calls[0][0]).toContain('DELETE FROM goal_allocations WHERE transaction_id=?');
    expect(calls[0][1]).toBe(42);
    expect(calls.slice(1).map(([, ...p]: unknown[]) => p)).toEqual([
      [1, 300, '2026-03-01', 42],
      [2, 200, '2026-03-01', 42],
    ]);
    // And it all happens inside one DB transaction
    expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
  });

  it('stores an expense paid from a goal as a negative allocation', async () => {
    // Given an expense paying 50 from goal 3
    // When it is updated
    await db.update(8, { amount: 50, type: 'expense', category_id: 1, account_id: 1, note: null, date: '2026-04-02' }, [{ goal_id: 3, amount: 50 }]);
    // Then the transaction's splits are replaced with one that takes 50 out
    const calls = allocationCalls();
    expect(calls[0][0]).toContain('DELETE FROM goal_allocations WHERE transaction_id=?');
    const [, ...params] = calls[1];
    expect(params).toEqual([3, -50, '2026-04-02', 8]);
  });

  it('leaves splits into completed goals alone when rewriting', async () => {
    // Given an old income that once put money into a goal since marked complete
    await db.update(8, { amount: 50, type: 'income', category_id: 1, account_id: 1, note: null, date: '2026-04-02' });
    // Then only splits into active goals are cleared — the finished goal keeps its history
    const [sql] = allocationCalls()[0];
    expect(sql).toContain('goal_id IN (SELECT id FROM goals WHERE archived_at IS NULL)');
  });

  it('clears the splits when an update removes them', async () => {
    // Given a transaction whose split was taken off in the form
    await db.update(8, { amount: 50, type: 'income', category_id: 1, account_id: 1, note: null, date: '2026-04-02' });
    // Then its allocations are deleted and none are inserted
    const calls = allocationCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toContain('DELETE FROM goal_allocations');
  });

  it('takes its goal splits with it on delete', async () => {
    // When a transaction is removed
    await db.remove(8);
    // Then its allocations are deleted before the row itself
    const sqls = mockDb.runAsync.mock.calls.map(([sql]: [string]) => sql);
    expect(sqls.findIndex((q: string) => q.includes('DELETE FROM goal_allocations'))).toBeLessThan(
      sqls.findIndex((q: string) => q.includes('DELETE FROM transactions')),
    );
  });

  it.each([
    ['removeByAccount', 'account_id=?'],
    ['removeByCategory', 'category_id=?'],
    ['removeByRecurring', 'recurring_transaction_id=?'],
  ] as const)('%s also clears the removed rows\' goal splits', async (method, where) => {
    // When transactions are bulk-deleted
    await db[method](4);
    // Then the matching allocations go first
    const [sql, param] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('DELETE FROM goal_allocations WHERE transaction_id IN (SELECT id FROM transactions WHERE');
    expect(sql).toContain(where);
    expect(param).toBe(4);
    expect(mockDb.runAsync.mock.calls[1][0]).toContain('DELETE FROM transactions');
  });
});

describe('useTransfersDb', () => {
  const db = useTransfersDb();

  it('passes 7 parameters for transfer insert and stores to_amount as null on same-currency', async () => {
    await db.insert({ from_account_id: 1, to_account_id: 2, amount: 100, to_amount: null, note: null, date: '2026-03-21', recurring_transaction_id: null });
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO transfers');
    expect(sql).toContain('to_amount');
    expect(params).toHaveLength(7);
    expect(params).toEqual([1, 2, 100, null, null, '2026-03-21', null]);
  });

  it('stores to_amount when provided for cross-currency transfers', async () => {
    await db.insert({ from_account_id: 1, to_account_id: 2, amount: 100, to_amount: 92.5, note: null, date: '2026-03-21', recurring_transaction_id: null });
    const [, ...params] = mockDb.runAsync.mock.calls[0];
    expect(params[3]).toBe(92.5);
  });

  it('passes 7 parameters for transfer update including to_amount', async () => {
    await db.update(3, { from_account_id: 1, to_account_id: 2, amount: 200, to_amount: 185, note: 'rent', date: '2026-03-21' });
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE transfers');
    expect(sql).toContain('to_amount=?');
    expect(params).toHaveLength(7);
    expect(params[3]).toBe(185);
    expect(params[6]).toBe(3);
  });
});

describe('useCategoriesDb', () => {
  const db = useCategoriesDb();

  it('should hardcode is_default to 0 and pass 4 parameters for insert', async () => {
    // Given a mocked SQLite context
    // When insert is called
    await db.insert({ name: 'Groceries', type: 'expense', color: '#ff0', icon: 'cart', is_default: 0 });
    // Then the SQL should contain "is_default" hardcoded to 0 and only 4 params
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('is_default');
    expect(sql).toContain(', 0)');
    expect(params).toHaveLength(4);
    expect(params).toEqual(['Groceries', 'expense', '#ff0', 'cart']);
  });
});

describe('useSettingsDb', () => {
  const db = useSettingsDb();

  it('should use INSERT OR REPLACE for set', async () => {
    // Given a mocked SQLite context
    // When set is called
    await db.set('currency', 'EUR');
    // Then runAsync should use INSERT OR REPLACE with 2 params
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT OR REPLACE');
    expect(params).toEqual(['currency', 'EUR']);
  });

  it('should use SELECT for get', async () => {
    // Given a mocked SQLite context
    // When get is called
    await db.get('currency');
    // Then getFirstAsync should be called with SELECT and the key
    const [sql, ...params] = mockDb.getFirstAsync.mock.calls[0];
    expect(sql).toContain('SELECT');
    expect(params).toEqual(['currency']);
  });
});

describe('useRecurringDb', () => {
  const db = useRecurringDb();

  it('should select account currency fields for recurring transactions', async () => {
    await db.getAll();

    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('a.currency as account_currency');
    expect(sql).toContain('ta.currency as to_account_currency');
  });
});

describe('useGoalsDb', () => {
  const db = useGoalsDb();

  const goal = { name: 'Japan trip', icon: 'flight', color: '#2196F3', account_id: 2, target_amount: 3000, target_date: '2026-12-31' };

  it('passes every goal field for insert', async () => {
    // Given a goal with a deadline
    // When it is inserted
    await db.insert(goal);
    // Then the row carries its name, look, account, target and deadline
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO goals');
    expect(params).toEqual(['Japan trip', 'flight', '#2196F3', 2, 3000, '2026-12-31']);
  });

  it('passes id as the last parameter for update', async () => {
    // Given an existing goal with no deadline
    // When it is updated
    await db.update(7, { ...goal, target_date: null });
    // Then the id binds last, after every column, and the deadline is null
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE goals');
    expect(params).toEqual(['Japan trip', 'flight', '#2196F3', 2, 3000, null, 7]);
  });

  it('deletes the goal\'s allocations along with it', async () => {
    // When goal 12 is removed
    await db.remove(12);
    // Then its allocations go first, then the goal, both for id 12
    const [allocSql, allocId] = mockDb.runAsync.mock.calls[0];
    const [goalSql, goalId] = mockDb.runAsync.mock.calls[1];
    expect(allocSql).toContain('DELETE FROM goal_allocations WHERE goal_id=?');
    expect(goalSql).toContain('DELETE FROM goals WHERE id=?');
    expect([allocId, goalId]).toEqual([12, 12]);
  });

  it('deletes an account\'s goals and their allocations', async () => {
    // When account 4 is deleted
    await db.removeByAccount(4);
    // Then the allocations of its goals go, then the goals
    const [allocSql, allocParam] = mockDb.runAsync.mock.calls[0];
    const [goalSql, goalParam] = mockDb.runAsync.mock.calls[1];
    expect(allocSql).toContain('goal_id IN (SELECT id FROM goals WHERE account_id=?)');
    expect(goalSql).toContain('DELETE FROM goals WHERE account_id=?');
    expect([allocParam, goalParam]).toEqual([4, 4]);
  });

  it('marks a goal complete, and restores it', async () => {
    // When goal 3 is completed, then restored
    await db.setArchived(3, '2026-10-29T10:00:00.000Z');
    await db.setArchived(3, null);
    // Then archived_at is set, then cleared
    expect(mockDb.runAsync.mock.calls[0]).toEqual(['UPDATE goals SET archived_at=? WHERE id=?', '2026-10-29T10:00:00.000Z', 3]);
    expect(mockDb.runAsync.mock.calls[1]).toEqual(['UPDATE goals SET archived_at=? WHERE id=?', null, 3]);
  });

  it('records a manual add as a positive allocation with no transaction', async () => {
    // When 250 is added to goal 3 by hand
    await db.allocate(3, 250, '2026-05-01', 'bonus');
    // Then one unlinked allocation is written
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO goal_allocations (goal_id, amount, date, note)');
    expect(params).toEqual([3, 250, '2026-05-01', 'bonus']);
  });

  it('sums allocations into saved and joins the account for getAll', async () => {
    // When goals are loaded
    await db.getAll();
    // Then each row carries what it holds and its account's name and currency
    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('FROM goals');
    expect(sql).toContain('JOIN accounts');
    expect(sql).toContain('SUM(ga.amount)');
    expect(sql).toContain('as saved');
    expect(sql).toContain('account_currency');
  });
});

describe('useBudgetsDb', () => {
  const db = useBudgetsDb();

  it('passes 4 parameters for budget insert including currency', async () => {
    await db.insert({ category_id: 5, amount: 500, period: 'monthly', currency: 'EUR' });
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('INSERT INTO budgets');
    expect(sql).toContain('currency');
    expect(params).toEqual([5, 500, 'monthly', 'EUR']);
  });

  it('passes id as last parameter for budget update and persists currency', async () => {
    await db.update(7, { category_id: 5, amount: 750, period: 'weekly', currency: 'JPY' });
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE budgets');
    expect(sql).toContain('currency=?');
    expect(params).toEqual([5, 750, 'weekly', 'JPY', 7]);
  });

  it('should pass the correct id for delete', async () => {
    // Given a mocked SQLite context
    // When remove is called with id 12
    await db.remove(12);
    // Then runAsync should be called with DELETE and id 12
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('DELETE FROM budgets');
    expect(params).toEqual([12]);
  });

  it('should delete budgets by category id', async () => {
    // Given a mocked SQLite context
    // When removeByCategory is called with category 4
    await db.removeByCategory(4);
    // Then runAsync should be called with DELETE filtering by category_id
    const [sql, ...params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('DELETE FROM budgets');
    expect(sql).toContain('category_id=?');
    expect(params).toEqual([4]);
  });

  it('should join categories for getAll', async () => {
    // Given a mocked SQLite context
    // When getAll is called
    await db.getAll();
    // Then getAllAsync should join budgets with categories
    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('FROM budgets');
    expect(sql).toContain('JOIN categories');
    expect(sql).toContain('category_name');
  });
});

describe('useImportDb — goals', () => {
  const db = useImportDb();

  // Every INSERT gets a fresh id, so remapped ids are distinguishable from the backup's own.
  let nextId: number;
  beforeEach(() => {
    nextId = 100;
    mockDb.runAsync.mockImplementation(async (sql: string) => ({
      changes: 1,
      lastInsertRowId: sql.startsWith('INSERT INTO') ? nextId++ : 0,
    }));
  });
  afterEach(() => {
    mockDb.runAsync.mockImplementation(async () => ({ changes: 1, lastInsertRowId: 1 }));
  });

  const backup: ExportData = {
    version: 1,
    categories: [{ id: 7, name: 'Travel', type: 'expense', color: '#2196F3', icon: 'flight', is_default: 0 }],
    accounts: [{ id: 2, name: 'Euro Bank', initial_balance: 0, currency: 'EUR', color: null, icon: null, account_type: 'cash', current_value: null, created_at: '2026-01-01' }],
    transactions: [{ id: 40, amount: 1000, type: 'income', category_id: 7, account_id: 2, note: null, date: '2026-03-01', recurring_transaction_id: null, created_at: '2026-03-01' }],
    transfers: [],
    goals: [
      // A savings-bucket goal, completed
      { id: 5, name: 'Laptop', icon: 'laptop', color: '#000', account_id: 2, target_amount: 1500, target_date: null, archived_at: '2026-09-01T00:00:00.000Z', created_at: '2026-02-01' },
      // A category goal from a backup written before migration 016
      { id: 6, category_id: 7, target_amount: 5000, currency: 'EUR', start_date: '2026-03-01', target_date: '2026-12-31', created_at: '2026-03-01' },
    ],
    goal_allocations: [
      { id: 1, goal_id: 5, amount: 300, date: '2026-03-01', transaction_id: 40, note: null, created_at: '2026-03-01' },
      { id: 2, goal_id: 6, amount: -50, date: '2026-03-02', transaction_id: null, note: 'release', created_at: '2026-03-02' },
      { id: 3, goal_id: 99, amount: 10, date: '2026-03-03', transaction_id: null, note: null, created_at: '2026-03-03' },
    ],
  };

  const insertsInto = (table: string) =>
    mockDb.runAsync.mock.calls.filter(([sql]: [string]) => sql.startsWith(`INSERT INTO ${table} `));

  it('wipes goal allocations along with goals before restoring', async () => {
    await db.importAll(backup);
    const sqls = mockDb.runAsync.mock.calls.map(([sql]: [string]) => sql);
    expect(sqls).toContain('DELETE FROM goal_allocations');
    expect(sqls).toContain('DELETE FROM goals');
  });

  it('restores a bucket goal as it was, including its completed state', async () => {
    // When the backup is imported
    await db.importAll(backup);
    // Then the first goal is written with every column
    const [, ...params] = insertsInto('goals')[0];
    expect(params).toEqual(['Laptop', 'laptop', '#000', 2, 1500, null, '2026-09-01T00:00:00.000Z', '2026-02-01']);
  });

  it('converts an old category goal on the way in', async () => {
    // When the backup is imported
    await db.importAll(backup);
    // Then the legacy goal takes its category's look and lands in the EUR account, active
    const [, ...params] = insertsInto('goals')[1];
    expect(params).toEqual(['Travel', 'flight', '#2196F3', 2, 5000, '2026-12-31', null, '2026-03-01']);
  });

  it('points allocations at the remapped goal ids and keeps transaction links', async () => {
    // Given ids are handed out in order: category 100, account 101, transaction 102, goals 103 and 104
    await db.importAll(backup);
    // Then each allocation follows its goal to the new id; the transaction keeps its own id
    const allocations = insertsInto('goal_allocations').map(([, ...p]: unknown[]) => p);
    expect(allocations).toEqual([
      [103, 300, '2026-03-01', 40, null, '2026-03-01'],
      [104, -50, '2026-03-02', null, 'release', '2026-03-02'],
    ]);
  });

  it('drops an allocation whose goal is not in the backup', async () => {
    // Given an allocation pointing at goal 99, which the backup does not hold
    await db.importAll(backup);
    // Then it is skipped rather than attached to some other goal
    expect(insertsInto('goal_allocations')).toHaveLength(2);
  });
});

describe('useRecurringDb.catchUp', () => {
  const db = useRecurringDb();
  const rec = {
    id: 9, amount: 50, kind: 'transaction' as const, type: 'expense' as const, category_id: 3, account_id: 1,
    to_account_id: null, note: null, frequency: 'monthly' as const,
    start_date: '2026-01-10', end_date: '2026-02-28', next_due_date: '2026-01-10',
  };

  it('creates no entry past the end date when several due dates were missed', async () => {
    // Given a monthly item from 10 Jan that ended on 28 Feb, caught up on 20 May
    await db.catchUp(rec, '2026-05-20');
    // Then only the January and February entries are written
    const dates = mockDb.runAsync.mock.calls
      .filter(([sql]: [string]) => sql.startsWith('INSERT INTO transactions'))
      .map((call: unknown[]) => call[6]);
    expect(dates).toEqual(['2026-01-10', '2026-02-10']);
  });

  it('switches the item off once its end date has passed', async () => {
    // When the same item is caught up
    await db.catchUp(rec, '2026-05-20');
    // Then its next due date moves on and it is marked inactive
    const update = mockDb.runAsync.mock.calls.find(([sql]: [string]) => sql.startsWith('UPDATE recurring_transactions'));
    expect(update?.slice(1)).toEqual(['2026-03-10', 0, 9]);
  });
});

describe('useImportDb — categories', () => {
  const db = useImportDb();

  it('does not merge an expense category into an income one of the same name', async () => {
    // Given the app has an income category called Gift
    mockDb.getAllAsync.mockResolvedValueOnce([{ id: 3, name: 'Gift', type: 'income' }]);
    // When a backup with an expense category called Gift is imported
    await db.importAll({
      version: 1,
      categories: [{ id: 6, name: 'Gift', type: 'expense', color: '#000000', icon: 'pets', is_default: 0 }],
      accounts: [],
      transactions: [],
      transfers: [],
    });
    // Then the expense category is added beside it
    const inserted = mockDb.runAsync.mock.calls.filter(([sql]: [string]) => sql.startsWith('INSERT INTO categories'));
    expect(inserted).toHaveLength(1);
  });
});

describe('useImportDb — existing categories', () => {
  const db = useImportDb();

  it('takes the icon and colour from the backup', async () => {
    // Given the app already has an expense category called Food
    mockDb.getAllAsync.mockResolvedValueOnce([{ id: 3, name: 'Food', type: 'expense' }]);
    // When a backup that styles Food differently is imported
    await db.importAll({
      version: 1,
      categories: [{ id: 7, name: 'Food', type: 'expense', color: '#000000', icon: 'pets', is_default: 1 }],
      accounts: [],
      transactions: [],
      transfers: [],
    });
    // Then the existing category is restyled, not duplicated
    expect(mockDb.runAsync).toHaveBeenCalledWith('UPDATE categories SET color=?, icon=? WHERE id=?', '#000000', 'pets', 3);
  });
});

describe('useImportDb — preferences', () => {
  const db = useImportDb();

  it('leaves every setting alone, so an unticked "Restore preferences" survives a restart', async () => {
    // Given a backup carrying preferences and a device-specific key that should never travel
    const backup = {
      version: 1, accounts: [], categories: [], transactions: [], transfers: [],
      settings: { currency: 'EUR', date_format: 'MM/DD/YYYY', theme_id: 'oled', google_email: 'someone@example.com' },
    } as ExportData;
    // When it is imported
    await db.importAll(backup);
    // Then nothing is written to the settings table; restoring them is up to the caller
    const settingsWrites = mockDb.runAsync.mock.calls.filter(([sql]: [string]) => sql.includes('settings'));
    expect(settingsWrites).toEqual([]);
  });
});

describe('useResetDb', () => {
  const db = useResetDb();

  it('removes every preference row, so the defaults still apply after a restart', async () => {
    // When the app is reset
    await db.resetAll();
    // Then each preference key is deleted from the settings table
    const sql: string = mockDb.execAsync.mock.calls[0][0];
    const deleted = sql.match(/DELETE FROM settings WHERE key IN \(([^)]*)\)/)?.[1];
    expect(deleted?.split(', ').map((k) => k.replace(/'/g, ''))).toEqual([...PREFERENCE_KEYS]);
  });

  it('keeps the device-specific settings such as the Google Drive link', async () => {
    // When the app is reset
    await db.resetAll();
    // Then no backup or device key is touched
    const sql: string = mockDb.execAsync.mock.calls[0][0];
    for (const key of ['google_drive_enabled', 'google_email', 'last_backup_at', 'export_directory_uri']) {
      expect(sql).not.toContain(key);
    }
  });
});
