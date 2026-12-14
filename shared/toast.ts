import { AccessibilityInfo } from 'react-native';
// eslint-disable-next-line no-restricted-imports -- this is where the library is wired up
import Toast from 'react-native-toast-message';

const VISIBLE_MS = 2000;

/**
 * Shows a short confirmation such as "Transaction saved" at the top of the screen. Every
 * confirmation goes through here, so they all look alike; ToastHost draws it.
 */
export function showToast(text: string) {
  // Android's Accessibility > "Time to take action" asks for longer; iOS returns VISIBLE_MS.
  AccessibilityInfo.getRecommendedTimeoutMillis(VISIBLE_MS).then((visibilityTime) => {
    Toast.show({ type: 'confirmation', text1: text, position: 'top', visibilityTime });
  });
}

// A sheet slides out for 220 ms and fades its backdrop for 150 ms, then hides its Modal.
const SHEET_CLOSE_MS = 500;

/**
 * showToast for a sheet that is closing as it saves. Shown straight away it could land in a host
 * inside that sheet, or behind it, and go or stay hidden while the sheet closes. Once the sheet has
 * gone, it lands on the screen or full-screen list underneath.
 */
export function showToastAfterSheetCloses(text: string) {
  setTimeout(() => showToast(text), SHEET_CLOSE_MS);
}
