import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import AccountIcon from '@/shared/components/AccountIcon';
import SearchModal from '@/shared/components/SearchModal';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { iconDisplayName, iconLabel, searchIcons } from '@/shared/icons';

const ROW_HEIGHT = 60;
/** Rows rendered before the first scroll: a little more than one phone screen. */
const INITIAL_ROWS = 15;

interface Props {
  visible: boolean;
  selectedIcon: string;
  /** Fill colour of the selected icon's badge, the colour chosen on the form. */
  color: string;
  /** Also offer FontAwesome 6 brand icons (accounts only). */
  includeBrands?: boolean;
  onSelect: (icon: string) => void;
  onClose: () => void;
}

/**
 * Full-screen searchable list of every icon the app can show, one row per icon with its name.
 * A list, not a grid, because about 15 rows fill a screen and each row costs about one grid tile,
 * so it has little to render when it opens.
 */
export default function IconPicker({ visible, selectedIcon, color, includeBrands = false, onSelect, onClose }: Props) {
  const { textColor, subColor, inputBg, borderColor } = useAppTheme();
  const [search, setSearch] = useState('');
  // A Modal renders its contents before it appears, so mounting the list with it held the modal
  // back about two seconds. The list mounts once the modal is on screen instead.
  const [isListMounted, setIsListMounted] = useState(false);

  const icons = useMemo(() => searchIcons(search, { includeBrands }), [search, includeBrands]);

  const close = () => {
    setSearch('');
    setIsListMounted(false);
    onClose();
  };

  const select = useCallback((icon: string) => {
    setSearch('');
    setIsListMounted(false);
    onSelect(icon);
  }, [onSelect]);

  return (
    <SearchModal
      visible={visible}
      title="Icon"
      search={search}
      onSearchChange={setSearch}
      placeholder="Search icons…"
      onClose={close}
      onShow={() => setIsListMounted(true)}
    >
      {isListMounted && (
        <FlatList
          data={icons}
          keyExtractor={(icon) => icon}
          keyboardShouldPersistTaps="handled"
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
          initialNumToRender={INITIAL_ROWS}
          maxToRenderPerBatch={INITIAL_ROWS}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={<Text style={[styles.empty, { color: subColor }]}>No icons match “{search.trim()}”</Text>}
          renderItem={({ item: icon }) => (
            <IconRow
              icon={icon}
              isSelected={icon === selectedIcon}
              selectedColor={color}
              badgeColor={inputBg}
              textColor={textColor}
              borderColor={borderColor}
              onSelect={select}
            />
          )}
        />
      )}
    </SearchModal>
  );
}

interface IconRowProps {
  icon: string;
  isSelected: boolean;
  selectedColor: string;
  badgeColor: string;
  textColor: string;
  borderColor: string;
  onSelect: (icon: string) => void;
}

/** One list row: the icon in a badge, its stored name, and a check when selected. Memoised so typing re-renders only changed rows. */
const IconRow = memo(function IconRow({ icon, isSelected, selectedColor, badgeColor, textColor, borderColor, onSelect }: IconRowProps) {
  return (
    <Pressable
      style={[styles.row, { borderBottomColor: borderColor }]}
      onPress={() => onSelect(icon)}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={iconLabel(icon)}
    >
      <View style={[styles.badge, { backgroundColor: isSelected ? selectedColor : badgeColor }]}>
        <AccountIcon name={icon} size={22} color={isSelected ? '#fff' : textColor} />
      </View>
      <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>{iconDisplayName(icon)}</Text>
      {isSelected && <MaterialIcons name="check" size={20} color={selectedColor} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  badge: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 15 },
  empty: { textAlign: 'center', marginTop: 24, fontSize: 14 },
});
