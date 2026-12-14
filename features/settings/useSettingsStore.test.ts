import { DEFAULT_PREFERENCES, useSettingsStore } from './useSettingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.setState({ currency: 'USD', accentColor: '#FFB300', numberFormat: 'en-US', biometricLock: false });
  });

  it('should have correct defaults', () => {
    // Given a fresh settings store
    // When getState is called
    const state = useSettingsStore.getState();
    // Then defaults should be USD, MD3 yellow, en-US
    expect(state.currency).toBe('USD');
    expect(state.accentColor).toBe('#FFB300');
    expect(state.numberFormat).toBe('en-US');
  });

  it('should update currency and accent color', () => {
    // Given a fresh store
    // When setCurrency and setAccentColor are called
    useSettingsStore.getState().setCurrency('EUR');
    useSettingsStore.getState().setAccentColor('#ef4444');
    // Then values should match
    expect(useSettingsStore.getState().currency).toBe('EUR');
    expect(useSettingsStore.getState().accentColor).toBe('#ef4444');
  });

  it('should have biometricLock defaulting to false', () => {
    // Given a fresh settings store
    // When getState is called
    const state = useSettingsStore.getState();
    // Then biometricLock should be false
    expect(state.biometricLock).toBe(false);
  });

  it('should update biometricLock', () => {
    // Given a fresh store
    // When setBiometricLock is called with true
    useSettingsStore.getState().setBiometricLock(true);
    // Then biometricLock should be true
    expect(useSettingsStore.getState().biometricLock).toBe(true);
  });

  it('should default dateFormat to DD/MM/YYYY and update via setter', () => {
    // Given a fresh store
    expect(useSettingsStore.getState().dateFormat).toBe('DD/MM/YYYY');
    // When setDateFormat is called
    useSettingsStore.getState().setDateFormat('MMM DD, YYYY');
    // Then dateFormat should match
    expect(useSettingsStore.getState().dateFormat).toBe('MMM DD, YYYY');
  });

  it('should put every preference back to its default on resetPreferences', () => {
    // Given a store where every preference has been changed
    const s = useSettingsStore.getState();
    s.setCurrency('EUR');
    s.setAccentColor('#ef4444');
    s.setNumberFormat('de-DE');
    s.setDateFormat('MMM DD, YYYY');
    s.setBiometricLock(true);
    s.setShowPctChange(false);
    s.setThemeId('oled');
    // When resetPreferences is called
    useSettingsStore.getState().resetPreferences();
    // Then each one matches the defaults a new install starts with
    expect(useSettingsStore.getState()).toMatchObject(DEFAULT_PREFERENCES);
  });
});
