import { type SQLiteDatabase } from 'expo-sqlite';
import { up as migration001 } from './migrations/001_initial';
import { up as migration002 } from './migrations/002_settings';
import { up as migration003 } from './migrations/003_category_colors';
import { up as migration004 } from './migrations/004_monefy_categories';
import { up as migration005 } from './migrations/005_unique_category_icons';
import { up as migration006 } from './migrations/006_update_category_colors';
import { up as migration007 } from './migrations/007_recurring_transactions';
import { up as migration008 } from './migrations/008_investment_accounts';
import { up as migration009 } from './migrations/009_recurring_transfers';
import { up as migration010 } from './migrations/010_transfers_nullable_accounts';
import { up as migration011 } from './migrations/011_account_currency_backfill';
import { up as migration012 } from './migrations/012_transfer_to_amount';
import { up as migration013 } from './migrations/013_budget_currency';
import { up as migration014 } from './migrations/014_recurring_quarterly';
import { up as migration015 } from './migrations/015_goals';
import { up as migration016 } from './migrations/016_goal_buckets';
import { up as migration017 } from './migrations/017_goal_archived';
import { up as migration018 } from './migrations/018_gift_income_icon';

const migrations = [
  { version: 1, up: migration001 },
  { version: 2, up: migration002 },
  { version: 3, up: migration003 },
  { version: 4, up: migration004 },
  { version: 5, up: migration005 },
  { version: 6, up: migration006 },
  { version: 7, up: migration007 },
  { version: 8, up: migration008 },
  { version: 9, up: migration009 },
  { version: 10, up: migration010 },
  { version: 11, up: migration011 },
  { version: 12, up: migration012 },
  { version: 13, up: migration013 },
  { version: 14, up: migration014 },
  { version: 15, up: migration015 },
  { version: 16, up: migration016 },
  { version: 17, up: migration017 },
  { version: 18, up: migration018 },
];

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const result = await db.getFirstAsync<{ version: number | null }>(
    'SELECT MAX(version) as version FROM schema_migrations'
  );
  const currentVersion = result?.version ?? 0;

  const pending = migrations.filter((m) => m.version > currentVersion);
  for (const migration of pending) {
    await migration.up(db);
    await db.runAsync(
      'INSERT INTO schema_migrations (version) VALUES (?)',
      migration.version
    );
  }

  // Foreign keys are off in every session: deletes cascade by hand (see db/index.ts), and rows may keep
  // the id of a deleted account or recurring item. Migrations 009, 010, 014 and 016 end with
  // `PRAGMA foreign_keys=on`, which lasts for the rest of the connection, so the session that ran
  // them would otherwise enforce keys that no later session does (#63).
  await db.execAsync('PRAGMA foreign_keys = OFF');
}
