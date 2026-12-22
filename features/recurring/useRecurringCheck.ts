import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useRecurringDb, useSettingsDb } from '@/db';
import { todayString } from '@/shared/dates';
import { useReloadStores } from '@/shared/store/useReloadStores';

export function useRecurringCheck() {
  const settingsDb = useSettingsDb();
  const recurringDb = useRecurringDb();
  const reloadStores = useReloadStores();
  const isRunningRef = useRef(false);

  useEffect(() => {
    // Also run once on mount (handles the initial app open, not just resume)
    runCheck();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      runCheck();
    });

    return () => subscription.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function runCheck() {
    if (isRunningRef.current) return;
    isRunningRef.current = true;

    try {
      const today = todayString();

      // Skip if already checked today
      const lastCheck = await settingsDb.get('last_recurring_check');
      if (lastCheck?.value === today) return;

      const due = await recurringDb.getDue(today);
      for (const rec of due) await recurringDb.catchUp(rec, today);
      if (due.length > 0) await reloadStores();

      await settingsDb.set('last_recurring_check', today);
    } catch {
      // Silently fail — will retry next app open
    } finally {
      isRunningRef.current = false;
    }
  }
}
