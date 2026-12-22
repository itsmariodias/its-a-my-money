import { useCallback } from 'react';
import { useAccountsDb, useBudgetsDb, useGoalsDb, useRecurringDb, useTransactionsDb, useTransfersDb } from '@/db';
import { useAccountsStore } from '@/features/accounts/useAccountsStore';
import { useBudgetsStore } from '@/features/budgets/useBudgetsStore';
import { useGoalsStore } from '@/features/goals/useGoalsStore';
import { useRecurringStore } from '@/features/recurring/useRecurringStore';
import { useTransactionsStore } from '@/features/transactions/useTransactionsStore';
import { useTransfersStore } from '@/features/transfers/useTransfersStore';

/**
 * Re-reads every stored list from SQLite. The tabs only reload when they regain focus, which
 * closing the Settings overlay or resuming the app does not trigger.
 *
 * Returns:
 *   A function that resolves once all the stores hold the current rows.
 */
export function useReloadStores(): () => Promise<void> {
  const accountsDb = useAccountsDb();
  const transactionsDb = useTransactionsDb();
  const transfersDb = useTransfersDb();
  const budgetsDb = useBudgetsDb();
  const goalsDb = useGoalsDb();
  const recurringDb = useRecurringDb();
  return useCallback(async () => {
    const [accounts, transactions, transfers, budgets, goals, recurring] = await Promise.all([
      accountsDb.getAll(),
      transactionsDb.getAll(),
      transfersDb.getAll(),
      budgetsDb.getAll(),
      goalsDb.getAll(),
      recurringDb.getAll(),
    ]);
    useAccountsStore.getState().setAccounts(accounts);
    useTransactionsStore.getState().setTransactions(transactions);
    useTransfersStore.getState().setTransfers(transfers);
    useBudgetsStore.getState().setBudgets(budgets);
    useGoalsStore.getState().setGoals(goals);
    useRecurringStore.getState().setRecurringTransactions(recurring);
    // The query helpers are rebuilt on every render but always wrap the same database.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
