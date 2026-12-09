import type { ReactNode } from 'react';
import { Modal, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/shared/components/Themed';
import { useAppTheme } from '@/shared/components/useAppTheme';

interface Props {
  visible: boolean;
  title: string;
  search: string;
  onSearchChange: (search: string) => void;
  placeholder: string;
  onClose: () => void;
  /** Called once the modal has finished opening. */
  onShow?: () => void;
  /** The results, rendered below the search bar; they fill the rest of the screen. */
  children: ReactNode;
}

/** Full-screen modal with a close button, a title and a search bar, used by the currency and icon pickers. */
export default function SearchModal({ visible, title, search, onSearchChange, placeholder, onClose, onShow, children }: Props) {
  const insets = useSafeAreaInsets();
  const { bg, cardBg, textColor, subColor, borderColor } = useAppTheme();

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose} onShow={onShow}>
      <View style={[styles.fullModal, { backgroundColor: bg }]}>
        <View style={[styles.header, { backgroundColor: cardBg, borderBottomColor: borderColor, paddingTop: insets.top + 14 }]}>
          <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
            <MaterialIcons name="close" size={24} color={subColor} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: textColor }]}>{title}</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={[styles.searchBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
          <MaterialIcons name="search" size={20} color={subColor} />
          <TextInput
            style={[styles.searchInput, { color: textColor }]}
            value={search}
            onChangeText={onSearchChange}
            placeholder={placeholder}
            placeholderTextColor={subColor}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => onSearchChange('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialIcons name="cancel" size={18} color={subColor} />
            </TouchableOpacity>
          )}
        </View>
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullModal: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  headerSpacer: { width: 24 },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 4 },
});
