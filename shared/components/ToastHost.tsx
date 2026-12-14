import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// eslint-disable-next-line no-restricted-imports -- this is where the library is wired up
import Toast, { type ToastConfig } from 'react-native-toast-message';
import { isLightColor } from '@/constants/theme';
import { useAppTheme } from '@/shared/components/useAppTheme';

function ConfirmationCard({ text }: { text: string }) {
  const { accentColor } = useAppTheme();
  // The accent reads on every theme; the OLED card colour would vanish against its black.
  const textColor = isLightColor(accentColor) ? '#000000' : '#ffffff';
  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: accentColor }]}
      // It sits over the header, so a tap clears it out of the way.
      onPress={() => Toast.hide()}
      activeOpacity={0.9}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityHint="Double tap to dismiss"
    >
      <MaterialIcons name="check-circle" size={20} color={textColor} />
      <Text style={[styles.text, { color: textColor }]} numberOfLines={2}>{text}</Text>
    </TouchableOpacity>
  );
}

const config: ToastConfig = {
  confirmation: ({ text1 }) => <ConfirmationCard text={text1 ?? ''} />,
};

/**
 * Where showToast's messages appear. A toast is drawn inside the window its host is mounted in, and
 * React Native Modals are windows of their own, so besides the one at the app root, every Modal
 * that stays open while a message shows (the full-screen lists, and sheets that stay open after
 * saving) mounts one too. The most recently mounted host shows the message.
 */
export default function ToastHost() {
  const insets = useSafeAreaInsets();
  return <Toast config={config} topOffset={insets.top + 8} />;
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    alignSelf: 'stretch',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  text: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});
