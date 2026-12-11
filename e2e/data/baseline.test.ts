import { isValidExport } from '@/features/settings/validation';
import baseline from './baseline.json';

describe('E2E baseline data', () => {
  it('is a backup the app accepts', () => {
    // Given the backup file the E2E flows import
    // When it goes through the same check as a real import
    // Then it is valid
    expect(isValidExport(baseline)).toBe(true);
  });
});
