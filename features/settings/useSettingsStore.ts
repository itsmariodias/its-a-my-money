import { create } from 'zustand';
import type { ThemeId } from '@/constants/theme';
import { DEFAULT_DATE_FORMAT, type DateFormatId } from '@/constants/dateFormats';

interface Preferences {
  currency: string;
  accentColor: string;
  numberFormat: string; // Intl locale key or 'plain'
  dateFormat: DateFormatId;
  biometricLock: boolean;
  showPctChange: boolean;
  themeId: ThemeId;
}

/** What a new install starts with, and what Reset All Data goes back to. */
export const DEFAULT_PREFERENCES: Preferences = {
  currency: 'USD',
  accentColor: '#FFB300',
  numberFormat: 'en-US',
  dateFormat: DEFAULT_DATE_FORMAT,
  biometricLock: false,
  showPctChange: true,
  themeId: 'mario-light',
};

/**
 * The settings-table keys that hold user preferences. The app reads a missing key
 * as its default, so deleting these rows resets the preferences.
 */
export const PREFERENCE_KEYS = [
  'currency',
  'accent_color',
  'number_format',
  'date_format',
  'biometric_lock',
  'show_pct_change',
  'theme_id',
] as const;

interface SettingsState extends Preferences {
  setCurrency: (code: string) => void;
  setAccentColor: (color: string) => void;
  setNumberFormat: (format: string) => void;
  setDateFormat: (format: DateFormatId) => void;
  setBiometricLock: (enabled: boolean) => void;
  setShowPctChange: (enabled: boolean) => void;
  setThemeId: (id: ThemeId) => void;
  resetPreferences: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  ...DEFAULT_PREFERENCES,
  setCurrency: (currency) => set({ currency }),
  setAccentColor: (accentColor) => set({ accentColor }),
  setNumberFormat: (numberFormat) => set({ numberFormat }),
  setDateFormat: (dateFormat) => set({ dateFormat }),
  setBiometricLock: (biometricLock) => set({ biometricLock }),
  setShowPctChange: (showPctChange) => set({ showPctChange }),
  setThemeId: (themeId) => set({ themeId }),
  resetPreferences: () => set(DEFAULT_PREFERENCES),
}));
