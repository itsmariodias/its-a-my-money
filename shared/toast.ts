import { AccessibilityInfo } from 'react-native';
// eslint-disable-next-line no-restricted-imports -- this is where the library is wired up
import { toast } from 'react-native-super-toast';
import { isLightColor } from '@/constants/theme';
import { useSettingsStore } from '@/features/settings/useSettingsStore';

const VISIBLE_MS = 2000;

/**
 * Shows a short confirmation such as "Transaction saved" at the top of the screen. Every
 * confirmation goes through here, so they all look alike. It is drawn natively in a window of its
 * own, so it can be called from any screen or sheet, including one that is closing.
 */
export function showToast(text: string) {
  // Android's Accessibility > "Time to take action" asks for longer; iOS returns VISIBLE_MS.
  AccessibilityInfo.getRecommendedTimeoutMillis(VISIBLE_MS).then((visibilityTime) => {
    const { accentColor } = useSettingsStore.getState();
    const textColor = isLightColor(accentColor) ? '#000000' : '#ffffff';
    // Each message is a new window, which opens above every sheet. Updating the one still showing
    // would leave it under a sheet opened since.
    toast.dismiss();
    toast.success(text, {
      duration: visibilityTime,
      style: { backgroundColor: accentColor, borderRadius: 12 },
      styles: { title: { color: textColor }, icon: { color: textColor } },
      onPress: () => toast.dismiss(),
    });
  });
}
