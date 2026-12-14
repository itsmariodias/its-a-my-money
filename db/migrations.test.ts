import { runMigrations } from '@/db/migrations';
import { getMockDb } from '../__mocks__/expo-sqlite';

const mockDb = getMockDb();

beforeEach(() => {
  jest.clearAllMocks();
});

const lastExec = () => mockDb.execAsync.mock.calls.at(-1)?.[0];

describe('runMigrations — foreign keys', () => {
  it('turns foreign keys off after migrations that turned them on', async () => {
    // Given a database at version 8, so 009, 010, 014 and 016 run and each ends with foreign_keys=on
    mockDb.getFirstAsync.mockResolvedValueOnce({ version: 8 });
    // When the migrations run
    await runMigrations(mockDb as never);
    // Then the session is left with foreign keys off, as every later session is
    expect(mockDb.execAsync.mock.calls.some(([sql]: [string]) => /foreign_keys=on/.test(sql))).toBe(true);
    expect(lastExec()).toBe('PRAGMA foreign_keys = OFF');
  });

  it('turns foreign keys off when nothing is pending', async () => {
    // Given a database that is already up to date
    mockDb.getFirstAsync.mockResolvedValueOnce({ version: 999 });
    // When the app starts
    await runMigrations(mockDb as never);
    // Then the setting is still made explicit, rather than left to the SQLite build's default
    expect(lastExec()).toBe('PRAGMA foreign_keys = OFF');
  });
});
