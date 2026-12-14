import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import AccountIcon from '@/shared/components/AccountIcon';
import IconPicker from '@/shared/components/IconPicker';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { sheetStyles } from '@/constants/sheetStyles';
import { iconDisplayName, iconLabel } from '@/shared/icons';

interface Props {
  icon: string;
  /** The colour chosen on the form, used behind the icon. */
  color: string;
  onChange: (icon: string) => void;
  /** Also offer FontAwesome 6 brand icons (accounts only). */
  includeBrands?: boolean;
}

/** The Icon section of the category, account and goal sheets: the current icon, opening IconPicker on tap. */
export default function IconField({ icon, color, onChange, includeBrands = false }: Props) {
  const { textColor, subColor, inputBg, borderColor } = useAppTheme();
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  return (
    <>
      <Text style={[sheetStyles.sectionLabel, { color: subColor }]}>Icon</Text>
      <TouchableOpacity
        style={[sheetStyles.pickerRow, { backgroundColor: inputBg, borderColor }]}
        onPress={() => setIsPickerOpen(true)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Icon: ${iconLabel(icon)}`}
      >
        <View style={[styles.tile, { backgroundColor: color }]}>
          <AccountIcon name={icon} size={22} color="#fff" />
        </View>
        <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>{iconDisplayName(icon)}</Text>
        <MaterialIcons name="chevron-right" size={20} color={subColor} />
      </TouchableOpacity>

      <IconPicker
        visible={isPickerOpen}
        selectedIcon={icon}
        color={color}
        includeBrands={includeBrands}
        onSelect={(picked) => {
          onChange(picked);
          setIsPickerOpen(false);
        }}
        onClose={() => setIsPickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tile: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 15 },
});
