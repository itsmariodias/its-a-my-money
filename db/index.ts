import type { Account, Budget, BudgetWithDetails, Category, Goal, GoalAllocation, GoalFields, GoalSplit, GoalWithDetails, RecurringTransaction, RecurringTransactionWithDetails, Transaction, TransactionWithDetails, Transfer, TransferWithDetails } from '@/types';
import { convertLegacyGoal, isLegacyGoal, type LegacyGoal } from '@/features/goals/legacyGoals';
import { dueDatesUntil } from '@/features/recurring/recurringUtils';
import { PREFERENCE_KEYS } from '@/features/settings/useSettingsStore';
import { useSQLiteContext } from 'expo-sqlite';

// --- Accounts ---

export function useAccountsDb() {
  const db = useSQLiteContext();

  return {
    getAll: () => db.getAllAsync<Account>('SELECT * FROM accounts ORDER BY name ASC'),

    insert: (account: Omit<Account, 'id' | 'created_at'>) =>
      db.runAsync(
        'INSERT INTO accounts (name, initial_balance, currency, color, icon, account_type, current_value) VALUES (?, ?, ?, ?, ?, ?, ?)',
        account.name, account.initial_balance, account.currency, account.color ?? null, account.icon ?? null,
        account.account_type ?? 'cash', account.current_value ?? null
      ),

    update: (id: number, account: Partial<Omit<Account, 'id' | 'created_at'>>) =>
      db.runAsync(
        'UPDATE accounts SET name=?, initial_balance=?, currency=?, color=?, icon=?, account_type=?, current_value=? WHERE id=?',
        account.name!, account.initial_balance!, account.currency!, account.color ?? null, account.icon ?? null,
        account.account_type ?? 'cash', account.current_value ?? null, id
      ),

    remove: (id: number) => db.runAsync('DELETE FROM accounts WHERE id=?', id),

    adjustInitialBalance: (id: number, delta: number) =>
      db.runAsync('UPDATE accounts SET initial_balance = initial_balance + ? WHERE id=?', delta, id),

    // Bump an investment account's current_value by `delta`. No-op for cash accounts
    // and for investment accounts with no current value set (P&L falls back to invested).
    adjustInvestmentCurrentValue: (id: number, delta: number) =>
      db.runAsync(
        "UPDATE accounts SET current_value = current_value + ? WHERE id=? AND account_type='investment' AND current_value IS NOT NULL",
        delta, id
      ),
  };
}

// --- Categories ---

export function useCategoriesDb() {
  const db = useSQLiteContext();

  return {
    getAll: () => db.getAllAsync<Category>('SELECT * FROM categories ORDER BY type, name ASC'),
    insert: (cat: Omit<Category, 'id'>) =>
      db.runAsync(
        'INSERT INTO categories (name, type, color, icon, is_default) VALUES (?, ?, ?, ?, 0)',
        cat.name, cat.type, cat.color, cat.icon
      ),
    update: (id: number, cat: Partial<Omit<Category, 'id'>>) =>
      db.runAsync(
        'UPDATE categories SET name=?, type=?, color=?, icon=? WHERE id=?',
        cat.name!, cat.type!, cat.color!, cat.icon!, id
      ),
    remove: (id: number) => db.runAsync('DELETE FROM categories WHERE id=?', id),
    countTransactions: (id: number) =>
      db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM transactions WHERE category_id=?', id),
  };
}

// --- Settings ---

export function useSettingsDb() {
  const db = useSQLiteContext();

  return {
    get: (key: string) =>
      db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key=?', key),
    set: (key: string, value: string) =>
      db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value),
  };
}

// --- Transactions ---

const TRANSACTION_SELECT = `
  SELECT t.*,
    c.name as category_name, c.color as category_color, c.icon as category_icon,
    a.name as account_name, a.currency as account_currency
  FROM transactions t
  JOIN categories c ON t.category_id = c.id
  JOIN accounts a ON t.account_id = a.id
`;

export function useTransactionsDb() {
  const db = useSQLiteContext();

  // income on an investment account bumps its current value up; expense drops it.
  const applyCurrentValueDelta = (accountId: number, type: 'income' | 'expense', amount: number) =>
    db.runAsync(
      "UPDATE accounts SET current_value = current_value + ? WHERE id=? AND account_type='investment' AND current_value IS NOT NULL",
      type === 'income' ? amount : -amount, accountId
    );

  // A transaction's goal splits are rewritten wholesale on every save: income reserves into each
  // goal, an expense takes out of it. Callers run this inside the transaction's own DB transaction.
  // Splits into archived goals are left alone: the form does not show those goals, so rewriting
  // would silently erase a finished goal's history.
  const replaceGoalSplits = async (txId: number, type: 'income' | 'expense', date: string, splits: GoalSplit[]) => {
    await db.runAsync(
      'DELETE FROM goal_allocations WHERE transaction_id=? AND goal_id IN (SELECT id FROM goals WHERE archived_at IS NULL)',
      txId
    );
    for (const s of splits) {
      if (s.amount <= 0) continue;
      await db.runAsync(
        'INSERT INTO goal_allocations (goal_id, amount, date, transaction_id) VALUES (?, ?, ?, ?)',
        s.goal_id, type === 'income' ? s.amount : -s.amount, date, txId
      );
    }
  };

  return {
    getAll: () =>
      db.getAllAsync<TransactionWithDetails>(
        `${TRANSACTION_SELECT} ORDER BY t.date DESC, t.created_at DESC`
      ),

    getByMonth: (year: number, month: number) =>
      db.getAllAsync<TransactionWithDetails>(
        `${TRANSACTION_SELECT}
         WHERE strftime('%Y', t.date) = ? AND strftime('%m', t.date) = ?
         ORDER BY t.date DESC, t.created_at DESC`,
        String(year), String(month).padStart(2, '0')
      ),

    insert: async (tx: Omit<Transaction, 'id' | 'created_at'>, goalSplits: GoalSplit[] = []) => {
      let result!: Awaited<ReturnType<typeof db.runAsync>>;
      await db.withTransactionAsync(async () => {
        result = await db.runAsync(
          'INSERT INTO transactions (amount, type, category_id, account_id, note, date, recurring_transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          tx.amount, tx.type, tx.category_id, tx.account_id, tx.note ?? null, tx.date, tx.recurring_transaction_id ?? null
        );
        await applyCurrentValueDelta(tx.account_id, tx.type, tx.amount);
        if (goalSplits.length > 0) {
          await replaceGoalSplits(result.lastInsertRowId, tx.type, tx.date, goalSplits);
        }
      });
      return result;
    },

    /** `goalSplits` replaces the transaction's splits; pass `[]` to clear them. */
    update: (id: number, tx: Partial<Omit<Transaction, 'id' | 'created_at'>>, goalSplits: GoalSplit[] = []) =>
      db.withTransactionAsync(async () => {
        const prev = await db.getFirstAsync<Transaction>('SELECT * FROM transactions WHERE id=?', id);
        await db.runAsync(
          'UPDATE transactions SET amount=?, type=?, category_id=?, account_id=?, note=?, date=? WHERE id=?',
          tx.amount!, tx.type!, tx.category_id!, tx.account_id!, tx.note ?? null, tx.date!, id
        );
        if (prev) {
          // reverse old
          await applyCurrentValueDelta(prev.account_id, prev.type === 'income' ? 'expense' : 'income', prev.amount);
        }
        await applyCurrentValueDelta(tx.account_id!, tx.type!, tx.amount!);
        await replaceGoalSplits(id, tx.type!, tx.date!, goalSplits);
      }),

    getById: (id: number) =>
      db.getFirstAsync<TransactionWithDetails>(
        `${TRANSACTION_SELECT} WHERE t.id = ?`, id
      ),

    remove: (id: number) =>
      db.withTransactionAsync(async () => {
        const prev = await db.getFirstAsync<Transaction>('SELECT * FROM transactions WHERE id=?', id);
        await db.runAsync('DELETE FROM goal_allocations WHERE transaction_id=?', id);
        await db.runAsync('DELETE FROM transactions WHERE id=?', id);
        if (prev) {
          await applyCurrentValueDelta(prev.account_id, prev.type === 'income' ? 'expense' : 'income', prev.amount);
        }
      }),

    // The bulk deletes take the goal splits of the removed rows with them, so no bucket keeps
    // money from a transaction that no longer exists.
    removeByAccount: (accountId: number) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM goal_allocations WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id=?)', accountId);
        await db.runAsync('DELETE FROM transactions WHERE account_id=?', accountId);
      }),

    removeByCategory: (categoryId: number) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM goal_allocations WHERE transaction_id IN (SELECT id FROM transactions WHERE category_id=?)', categoryId);
        await db.runAsync('DELETE FROM transactions WHERE category_id=?', categoryId);
      }),

    removeByRecurring: (recurringId: number) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM goal_allocations WHERE transaction_id IN (SELECT id FROM transactions WHERE recurring_transaction_id=?)', recurringId);
        await db.runAsync('DELETE FROM transactions WHERE recurring_transaction_id=?', recurringId);
      }),
  };
}

// --- Balance ---

export function useBalanceDb() {
  const db = useSQLiteContext();

  return {
    getTotalBalance: () =>
      db.getFirstAsync<{ total_balance: number }>(`
        SELECT
          (SELECT COALESCE(SUM(initial_balance), 0) FROM accounts) +
          (SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE -amount END), 0) FROM transactions)
        AS total_balance
      `),
  };
}

// --- Reset ---

export function useResetDb() {
  const db = useSQLiteContext();

  return {
    resetAll: async () => {
      await db.execAsync(`
        DELETE FROM recurring_transactions;
        DELETE FROM transactions;
        DELETE FROM transfers;
        DELETE FROM budgets;
        DELETE FROM goal_allocations;
        DELETE FROM goals;
        DELETE FROM accounts;
        DELETE FROM categories;
        INSERT INTO accounts (name, initial_balance, currency, color, icon)
          VALUES ('Cash', 0, 'USD', '#4CAF50', 'account-balance-wallet');
        INSERT INTO categories (name, type, color, icon, is_default) VALUES
          ('Bills', 'expense', '#607D8B', 'receipt', 1),
          ('Car', 'expense', '#2196F3', 'directions-car', 1),
          ('Clothes', 'expense', '#9C27B0', 'checkroom', 1),
          ('Communications', 'expense', '#00BCD4', 'phone', 1),
          ('Eating out', 'expense', '#FF5722', 'restaurant', 1),
          ('Entertainment', 'expense', '#FF9800', 'movie', 1),
          ('Food', 'expense', '#4CAF50', 'local-grocery-store', 1),
          ('Gifts', 'expense', '#E91E63', 'card-giftcard', 1),
          ('Health', 'expense', '#F44336', 'local-hospital', 1),
          ('House', 'expense', '#795548', 'home', 1),
          ('Pets', 'expense', '#8BC34A', 'pets', 1),
          ('Sports', 'expense', '#CDDC39', 'sports-soccer', 1),
          ('Taxi', 'expense', '#FFC107', 'local-taxi', 1),
          ('Toiletry', 'expense', '#FFEB3B', 'soap', 1),
          ('Transport', 'expense', '#3F51B5', 'directions-bus', 1),
          ('Other Expense', 'expense', '#9E9E9E', 'more-horiz', 1),
          ('Deposits', 'income', '#03A9F4', 'account-balance', 1),
          ('Freelance', 'income', '#673AB7', 'laptop', 1),
          ('Gift', 'income', '#E91E63', 'volunteer-activism', 1),
          ('Investment', 'income', '#4CAF50', 'trending-up', 1),
          ('Salary', 'income', '#4CAF50', 'work', 1),
          ('Savings', 'income', '#009688', 'savings', 1),
          ('Other Income', 'income', '#9E9E9E', 'attach-money', 1);
        DELETE FROM settings WHERE key IN (${PREFERENCE_KEYS.map((k) => `'${k}'`).join(', ')});
      `);
    },
  };
}

// --- Import ---

export interface ExportData {
  version: number;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring_transactions?: RecurringTransaction[];
  budgets?: Budget[];
  /** Backups from before migration 016 hold the old category-based shape; import converts them. */
  goals?: (Goal | LegacyGoal)[];
  goal_allocations?: GoalAllocation[];
  settings?: { currency?: string; accent_color?: string; number_format?: string; biometric_lock?: string; theme_id?: string; show_pct_change?: string; date_format?: string };
}

export function useImportDb() {
  const db = useSQLiteContext();

  return {
    importAll: async (data: ExportData) => {
      await db.withTransactionAsync(async () => {
        // 1. Wipe transactions, transfers, budgets, goals, accounts (not categories)
        await db.runAsync('DELETE FROM recurring_transactions');
        await db.runAsync('DELETE FROM transfers');
        await db.runAsync('DELETE FROM transactions');
        await db.runAsync('DELETE FROM budgets');
        await db.runAsync('DELETE FROM goal_allocations');
        await db.runAsync('DELETE FROM goals');
        await db.runAsync('DELETE FROM accounts');

        // 2. Categories: merge by type and name. Existing ones take the backup's icon and
        //    colour, new ones are inserted, and those the backup does not have are kept.
        //    Build a remapping from ExportData category ID → actual DB category ID.
        const existing = await db.getAllAsync<{ id: number; name: string; type: string }>(
          'SELECT id, name, type FROM categories'
        );
        const existingIdByKey = new Map(existing.map((c) => [`${c.type}:${c.name}`, c.id]));
        const categoryIdMap = new Map<number, number>();

        for (const cat of data.categories) {
          const existingId = existingIdByKey.get(`${cat.type}:${cat.name}`);
          if (existingId !== undefined) {
            await db.runAsync('UPDATE categories SET color=?, icon=? WHERE id=?', cat.color, cat.icon, existingId);
            categoryIdMap.set(cat.id, existingId);
          } else {
            const result = await db.runAsync(
              'INSERT INTO categories (name, type, color, icon, is_default) VALUES (?, ?, ?, ?, ?)',
              cat.name, cat.type, cat.color, cat.icon, cat.is_default
            );
            categoryIdMap.set(cat.id, result.lastInsertRowId);
          }
        }

        // 3. Accounts
        for (const acc of data.accounts) {
          await db.runAsync(
            'INSERT INTO accounts (id, name, initial_balance, currency, color, icon, account_type, current_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            acc.id, acc.name, acc.initial_balance, acc.currency, acc.color ?? null, acc.icon ?? null,
            acc.account_type ?? 'cash', acc.current_value ?? null, acc.created_at
          );
        }

        // 4. Recurring transactions (remap category_id)
        const recurringIdMap = new Map<number, number>();
        if (data.recurring_transactions) {
          for (const rec of data.recurring_transactions) {
            const kind = rec.kind ?? 'transaction';
            const actualCategoryId = rec.category_id != null
              ? (categoryIdMap.get(rec.category_id) ?? rec.category_id)
              : null;
            const result = await db.runAsync(
              'INSERT INTO recurring_transactions (amount, kind, type, category_id, account_id, to_account_id, note, frequency, start_date, end_date, next_due_date, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
              rec.amount, kind, rec.type ?? null, actualCategoryId, rec.account_id, rec.to_account_id ?? null,
              rec.note ?? null, rec.frequency, rec.start_date, rec.end_date ?? null, rec.next_due_date, rec.is_active, rec.created_at
            );
            recurringIdMap.set(rec.id, result.lastInsertRowId);
          }
        }

        // 5. Transactions (remap category_id to actual DB id)
        for (const tx of data.transactions) {
          const actualCategoryId = categoryIdMap.get(tx.category_id) ?? tx.category_id;
          const actualRecurringId = tx.recurring_transaction_id != null
            ? (recurringIdMap.get(tx.recurring_transaction_id) ?? null)
            : null;
          await db.runAsync(
            'INSERT INTO transactions (id, amount, type, category_id, account_id, note, date, recurring_transaction_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            tx.id, tx.amount, tx.type, actualCategoryId, tx.account_id, tx.note ?? null, tx.date, actualRecurringId, tx.created_at
          );
        }

        // 6. Transfers (remap recurring_transaction_id if present)
        for (const tr of data.transfers) {
          const actualRecurringId = tr.recurring_transaction_id != null
            ? (recurringIdMap.get(tr.recurring_transaction_id) ?? null)
            : null;
          await db.runAsync(
            'INSERT INTO transfers (id, from_account_id, to_account_id, amount, to_amount, note, date, recurring_transaction_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            tr.id, tr.from_account_id, tr.to_account_id, tr.amount, tr.to_amount ?? null,
            tr.note ?? null, tr.date, actualRecurringId, tr.created_at
          );
        }

        // 7. Budgets (remap category_id to actual DB id)
        if (data.budgets) {
          for (const b of data.budgets) {
            const actualCategoryId = categoryIdMap.get(b.category_id) ?? b.category_id;
            await db.runAsync(
              'INSERT INTO budgets (category_id, amount, period, currency, created_at) VALUES (?, ?, ?, ?, ?)',
              actualCategoryId, b.amount, b.period, b.currency, b.created_at
            );
          }
        }

        // 8. Goals and their allocations. Old category-based goals are converted on the way in;
        //    goal ids are remapped for the allocations. Accounts and transactions keep their ids.
        const goalIdMap = new Map<number, number>();
        if (data.goals) {
          for (const g of data.goals) {
            const goal = isLegacyGoal(g) ? convertLegacyGoal(g, data.categories, data.accounts) : g;
            if (!goal) continue;
            const result = await db.runAsync(
              'INSERT INTO goals (name, icon, color, account_id, target_amount, target_date, archived_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              goal.name, goal.icon, goal.color, goal.account_id, goal.target_amount, goal.target_date ?? null, goal.archived_at ?? null, goal.created_at
            );
            goalIdMap.set(g.id, result.lastInsertRowId);
          }
        }
        if (data.goal_allocations) {
          for (const ga of data.goal_allocations) {
            const actualGoalId = goalIdMap.get(ga.goal_id);
            if (actualGoalId == null) continue;
            await db.runAsync(
              'INSERT INTO goal_allocations (goal_id, amount, date, transaction_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
              actualGoalId, ga.amount, ga.date, ga.transaction_id ?? null, ga.note ?? null, ga.created_at
            );
          }
        }

        // Preferences are not written here: doImport restores them only when the user asks to.
      });
    },
  };
}

// --- Transfers ---

const TRANSFER_SELECT = `
  SELECT t.*,
    fa.name as from_account_name, fa.color as from_account_color, fa.icon as from_account_icon,
    fa.currency as from_account_currency,
    ta.name as to_account_name, ta.color as to_account_color, ta.icon as to_account_icon,
    ta.currency as to_account_currency
  FROM transfers t
  LEFT JOIN accounts fa ON fa.id = t.from_account_id
  LEFT JOIN accounts ta ON ta.id = t.to_account_id
`;

export function useTransfersDb() {
  const db = useSQLiteContext();

  // Money flowing INTO an investment account increases its current value;
  // money flowing OUT decreases it. Keeps P&L a measure of market movement, not cash flows.
  // `fromAmount` debits the source; `toAmount` credits the destination — they differ on
  // cross-currency transfers (each side is in its own account's currency).
  const applyCurrentValueDelta = async (
    fromId: number | null,
    toId: number | null,
    fromAmount: number,
    toAmount: number,
  ) => {
    if (fromId != null) {
      await db.runAsync(
        "UPDATE accounts SET current_value = current_value + ? WHERE id=? AND account_type='investment' AND current_value IS NOT NULL",
        -fromAmount, fromId
      );
    }
    if (toId != null) {
      await db.runAsync(
        "UPDATE accounts SET current_value = current_value + ? WHERE id=? AND account_type='investment' AND current_value IS NOT NULL",
        toAmount, toId
      );
    }
  };

  return {
    getAll: () =>
      db.getAllAsync<TransferWithDetails>(
        `${TRANSFER_SELECT} ORDER BY t.date DESC, t.created_at DESC`
      ),

    getById: (id: number) =>
      db.getFirstAsync<TransferWithDetails>(
        `${TRANSFER_SELECT} WHERE t.id = ?`, id
      ),

    insert: async (transfer: Omit<Transfer, 'id' | 'created_at'>) => {
      let result!: Awaited<ReturnType<typeof db.runAsync>>;
      const toAmount = transfer.to_amount ?? transfer.amount;
      await db.withTransactionAsync(async () => {
        result = await db.runAsync(
          'INSERT INTO transfers (from_account_id, to_account_id, amount, to_amount, note, date, recurring_transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          transfer.from_account_id, transfer.to_account_id, transfer.amount, transfer.to_amount ?? null,
          transfer.note ?? null, transfer.date, transfer.recurring_transaction_id ?? null
        );
        await applyCurrentValueDelta(transfer.from_account_id, transfer.to_account_id, transfer.amount, toAmount);
      });
      return result;
    },

    update: (id: number, transfer: Partial<Omit<Transfer, 'id' | 'created_at'>>) =>
      db.withTransactionAsync(async () => {
        const prev = await db.getFirstAsync<Transfer>('SELECT * FROM transfers WHERE id=?', id);
        await db.runAsync(
          'UPDATE transfers SET from_account_id=?, to_account_id=?, amount=?, to_amount=?, note=?, date=? WHERE id=?',
          transfer.from_account_id!, transfer.to_account_id!, transfer.amount!, transfer.to_amount ?? null,
          transfer.note ?? null, transfer.date!, id
        );
        if (prev) {
          // reverse old (swap sides + negate)
          const prevTo = prev.to_amount ?? prev.amount;
          await applyCurrentValueDelta(prev.to_account_id, prev.from_account_id, prevTo, prev.amount);
        }
        const newTo = transfer.to_amount ?? transfer.amount!;
        await applyCurrentValueDelta(transfer.from_account_id!, transfer.to_account_id!, transfer.amount!, newTo);
      }),

    remove: (id: number) =>
      db.withTransactionAsync(async () => {
        const prev = await db.getFirstAsync<Transfer>('SELECT * FROM transfers WHERE id=?', id);
        await db.runAsync('DELETE FROM transfers WHERE id=?', id);
        if (prev) {
          const prevTo = prev.to_amount ?? prev.amount;
          await applyCurrentValueDelta(prev.to_account_id, prev.from_account_id, prevTo, prev.amount);
        }
      }),

    getByAccount: (accountId: number) =>
      db.getAllAsync<Transfer>(
        'SELECT * FROM transfers WHERE from_account_id=? OR to_account_id=?', accountId, accountId
      ),

    removeByAccount: (accountId: number) =>
      db.runAsync('DELETE FROM transfers WHERE from_account_id=? OR to_account_id=?', accountId, accountId),

    removeByRecurring: (recurringId: number) =>
      db.runAsync('DELETE FROM transfers WHERE recurring_transaction_id=?', recurringId),
  };
}

// --- Recurring Transactions ---

const RECURRING_SELECT = `
  SELECT r.*,
    c.name as category_name, c.color as category_color, c.icon as category_icon,
    a.name as account_name, a.currency as account_currency,
    ta.name as to_account_name, ta.color as to_account_color, ta.icon as to_account_icon, ta.currency as to_account_currency
  FROM recurring_transactions r
  LEFT JOIN categories c ON r.category_id = c.id
  JOIN accounts a ON r.account_id = a.id
  LEFT JOIN accounts ta ON ta.id = r.to_account_id
`;

export function useRecurringDb() {
  const db = useSQLiteContext();

  return {
    getAll: () =>
      db.getAllAsync<RecurringTransactionWithDetails>(
        `${RECURRING_SELECT} ORDER BY r.next_due_date ASC`
      ),

    /** Active items with a due date on or before today. Not filtered by end date: an item that
     *  ended while the app was closed still has the dates before its end to catch up on. */
    getDue: (today: string) =>
      db.getAllAsync<RecurringTransactionWithDetails>(
        `${RECURRING_SELECT} WHERE r.is_active = 1 AND r.next_due_date <= ?`,
        today
      ),

    getById: (id: number) =>
      db.getFirstAsync<RecurringTransactionWithDetails>(
        `${RECURRING_SELECT} WHERE r.id = ?`, id
      ),

    insert: (rec: Omit<RecurringTransaction, 'id' | 'created_at'>) =>
      db.runAsync(
        'INSERT INTO recurring_transactions (amount, kind, type, category_id, account_id, to_account_id, note, frequency, start_date, end_date, next_due_date, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        rec.amount, rec.kind, rec.type ?? null, rec.category_id ?? null, rec.account_id, rec.to_account_id ?? null,
        rec.note ?? null, rec.frequency, rec.start_date, rec.end_date ?? null, rec.next_due_date, rec.is_active
      ),

    update: (id: number, rec: Partial<Omit<RecurringTransaction, 'id' | 'created_at'>>) =>
      db.runAsync(
        'UPDATE recurring_transactions SET amount=?, kind=?, type=?, category_id=?, account_id=?, to_account_id=?, note=?, frequency=?, start_date=?, end_date=?, next_due_date=?, is_active=? WHERE id=?',
        rec.amount!, rec.kind!, rec.type ?? null, rec.category_id ?? null, rec.account_id!, rec.to_account_id ?? null,
        rec.note ?? null, rec.frequency!, rec.start_date!, rec.end_date ?? null, rec.next_due_date!, rec.is_active!, id
      ),

    /**
     * Writes an entry for every date the item has been due on up to `today` (never past its end
     * date), then moves next_due_date on and deactivates the item once its end date has passed.
     * One SQL transaction per item; don't call it inside another.
     */
    catchUp: (rec: Omit<RecurringTransaction, 'created_at' | 'is_active'>, today: string) => {
      const { dates, nextDueDate, isActive } = dueDatesUntil(rec, today);
      const shiftInvestment = (delta: number, accountId: number) =>
        db.runAsync(
          "UPDATE accounts SET current_value = current_value + ? WHERE id=? AND account_type='investment' AND current_value IS NOT NULL",
          delta, accountId
        );
      return db.withTransactionAsync(async () => {
        for (const date of dates) {
          if (rec.kind === 'transfer') {
            await db.runAsync(
              'INSERT INTO transfers (from_account_id, to_account_id, amount, note, date, recurring_transaction_id) VALUES (?, ?, ?, ?, ?, ?)',
              rec.account_id, rec.to_account_id!, rec.amount, rec.note ?? null, date, rec.id
            );
            // Mirror useTransfersDb.insert: shift current_value on investment accounts
            await shiftInvestment(-rec.amount, rec.account_id);
            await shiftInvestment(rec.amount, rec.to_account_id!);
          } else {
            await db.runAsync(
              'INSERT INTO transactions (amount, type, category_id, account_id, note, date, recurring_transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
              rec.amount, rec.type!, rec.category_id!, rec.account_id, rec.note ?? null, date, rec.id
            );
            // Mirror useTransactionsDb.insert: shift current_value on investment accounts
            await shiftInvestment(rec.type === 'income' ? rec.amount : -rec.amount, rec.account_id);
          }
        }
        await db.runAsync(
          'UPDATE recurring_transactions SET next_due_date=?, is_active=? WHERE id=?',
          nextDueDate, isActive ? 1 : 0, rec.id
        );
      });
    },

    updateNextDueDate: (id: number, nextDate: string, isActive: number) =>
      db.runAsync(
        'UPDATE recurring_transactions SET next_due_date=?, is_active=? WHERE id=?',
        nextDate, isActive, id
      ),

    remove: (id: number) => db.runAsync('DELETE FROM recurring_transactions WHERE id=?', id),

    removeByAccount: (accountId: number) =>
      db.runAsync('DELETE FROM recurring_transactions WHERE account_id=? OR to_account_id=?', accountId, accountId),

    removeByCategory: (categoryId: number) =>
      db.runAsync('DELETE FROM recurring_transactions WHERE category_id=?', categoryId),
  };
}

// --- Goals ---

const GOAL_SELECT = `
  SELECT g.*, a.name as account_name, a.currency as account_currency,
    COALESCE((SELECT SUM(ga.amount) FROM goal_allocations ga WHERE ga.goal_id = g.id), 0) as saved
  FROM goals g
  JOIN accounts a ON a.id = g.account_id
`;

export function useGoalsDb() {
  const db = useSQLiteContext();

  return {
    getAll: () =>
      db.getAllAsync<GoalWithDetails>(`${GOAL_SELECT} ORDER BY a.name ASC, g.name ASC`),

    insert: (goal: GoalFields) =>
      db.runAsync(
        'INSERT INTO goals (name, icon, color, account_id, target_amount, target_date) VALUES (?, ?, ?, ?, ?, ?)',
        goal.name, goal.icon, goal.color, goal.account_id, goal.target_amount, goal.target_date
      ),

    update: (id: number, goal: GoalFields) =>
      db.runAsync(
        'UPDATE goals SET name=?, icon=?, color=?, account_id=?, target_amount=?, target_date=? WHERE id=?',
        goal.name, goal.icon, goal.color, goal.account_id, goal.target_amount, goal.target_date ?? null, id
      ),

    remove: (id: number) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM goal_allocations WHERE goal_id=?', id);
        await db.runAsync('DELETE FROM goals WHERE id=?', id);
      }),

    removeByAccount: (accountId: number) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM goal_allocations WHERE goal_id IN (SELECT id FROM goals WHERE account_id=?)', accountId);
        await db.runAsync('DELETE FROM goals WHERE account_id=?', accountId);
      }),

    /** Marks a goal complete (a timestamp) or restores it (null). */
    setArchived: (id: number, archivedAt: string | null) =>
      db.runAsync('UPDATE goals SET archived_at=? WHERE id=?', archivedAt, id),

    /** A manual move: positive adds money to the goal, negative releases it back to the account. */
    allocate: (goalId: number, amount: number, date: string, note: string | null) =>
      db.runAsync(
        'INSERT INTO goal_allocations (goal_id, amount, date, note) VALUES (?, ?, ?, ?)',
        goalId, amount, date, note
      ),

    getAllocationsForTransaction: (transactionId: number) =>
      db.getAllAsync<GoalAllocation>('SELECT * FROM goal_allocations WHERE transaction_id=?', transactionId),
  };
}

// --- Budgets ---

const BUDGET_SELECT = `
  SELECT b.*, c.name as category_name, c.color as category_color, c.icon as category_icon
  FROM budgets b
  JOIN categories c ON c.id = b.category_id
`;

export function useBudgetsDb() {
  const db = useSQLiteContext();

  return {
    getAll: () =>
      db.getAllAsync<BudgetWithDetails>(`${BUDGET_SELECT} ORDER BY c.name ASC`),

    insert: (budget: Omit<Budget, 'id' | 'created_at'>) =>
      db.runAsync(
        'INSERT INTO budgets (category_id, amount, period, currency) VALUES (?, ?, ?, ?)',
        budget.category_id, budget.amount, budget.period, budget.currency
      ),

    update: (id: number, budget: Partial<Omit<Budget, 'id' | 'created_at'>>) =>
      db.runAsync(
        'UPDATE budgets SET category_id=?, amount=?, period=?, currency=? WHERE id=?',
        budget.category_id!, budget.amount!, budget.period!, budget.currency!, id
      ),

    remove: (id: number) => db.runAsync('DELETE FROM budgets WHERE id=?', id),

    removeByCategory: (categoryId: number) =>
      db.runAsync('DELETE FROM budgets WHERE category_id=?', categoryId),
  };
}
