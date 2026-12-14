import { Platform } from 'react-native';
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
    // Above the tab bar rather than over it, so the tabs keep taking taps (#66). Android already
    // places the snackbar above the navigation bar (measured on the E2E screenshots); iOS is unchecked.
    marginBottom: TAB_BAR_HEIGHT + GAP_ABOVE_TAB_BAR + (Platform.OS === 'ios' ? initialWindowMetrics?.insets.bottom ?? 0 : 0),
  });
}

// A sheet slides out for 220 ms and fades its backdrop for 150 ms, then hides its Modal.
const SHEET_CLOSE_MS = 500;

/**
 * showToast for a sheet that is closing as it saves. While a Modal has focus the snackbar attaches
 * to that Modal's view, so shown straight away it would go when the sheet does. Shown once the sheet
 * has gone, it lands on the screen or full-screen list underneath. (Modal's onDismiss would say
 * exactly when, but React Native only fires it on iOS.)
 */
export function showToastAfterSheetCloses(text: string) {
  setTimeout(() => showToast(text), SHEET_CLOSE_MS);
}
