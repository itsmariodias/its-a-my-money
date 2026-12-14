import { Snackbar } from 'react-native-snackbar';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { TAB_BAR_HEIGHT } from '@/constants/layout';
import { isLightColor } from '@/constants/theme';
import { useSettingsStore } from '@/features/settings/useSettingsStore';

const GAP_ABOVE_TAB_BAR = 8;

/**
 * Shows a short confirmation such as "Transaction saved". Every confirmation goes through here, so
 * they all look alike. It is the native snackbar, which shows above sheets and the full-screen
 * lists (all React Native Modals), where a JS view at the app's root would be hidden.
 */
export function showToast(text: string) {
  const { accentColor } = useSettingsStore.getState();
  Snackbar.show({
    text,
    duration: Snackbar.LENGTH_SHORT,
    // The accent reads on every theme; the OLED card colour would vanish against its black.
    backgroundColor: accentColor,
    textColor: isLightColor(accentColor) ? '#000000' : '#ffffff',
    // Above the tab bar rather than over it, so the tabs keep taking taps (#66).
    marginBottom: TAB_BAR_HEIGHT + (initialWindowMetrics?.insets.bottom ?? 0) + GAP_ABOVE_TAB_BAR,
  });
}
