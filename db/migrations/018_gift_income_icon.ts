import { type SQLiteDatabase } from 'expo-sqlite';

/**
 * Gives the default income Gift category its own icon. Its 'redeem' draws the same glyph as
 * 'card-giftcard' on the default expense Gifts, so the two looked identical; 005 missed this.
 * Leaves a Gift whose icon the user has changed alone.
 */
export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    UPDATE categories SET icon='volunteer-activism'
    WHERE name='Gift' AND type='income' AND is_default=1 AND icon='redeem';
  `);
}
