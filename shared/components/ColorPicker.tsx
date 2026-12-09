import { TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { sheetStyles } from '@/constants/sheetStyles';

export const PRESET_COLORS = [
  '#F44336', '#E91E63', '#9C27B0', '#673AB7',
  '#3F51B5', '#2196F3', '#03A9F4', '#00BCD4',
  '#009688', '#4CAF50', '#8BC34A', '#CDDC39',
  '#FFEB3B', '#FFC107', '#FF9800', '#FF5722',
  '#795548', '#9E9E9E', '#607D8B',
];

const COLOR_NAMES: Record<string, string> = {
  '#F44336': 'Red',         '#E91E63': 'Pink',        '#9C27B0': 'Purple',      '#673AB7': 'Deep purple',
  '#3F51B5': 'Indigo',      '#2196F3': 'Blue',         '#03A9F4': 'Light blue',  '#00BCD4': 'Cyan',
  '#009688': 'Teal',        '#4CAF50': 'Green',        '#8BC34A': 'Light green', '#CDDC39': 'Lime',
  '#FFEB3B': 'Yellow',      '#FFC107': 'Amber',        '#FF9800': 'Orange',      '#FF5722': 'Deep orange',
  '#795548': 'Brown',       '#9E9E9E': 'Grey',         '#607D8B': 'Blue grey',
};

interface Props {
  color: string;
  onChange: (color: string) => void;
}

/** The Color section (preset swatches) shared by the category, account and goal form sheets. */
export default function ColorPicker({ color, onChange }: Props) {
  const { subColor } = useAppTheme();

  return (
    <>
      <Text style={[sheetStyles.sectionLabel, { color: subColor }]}>Color</Text>
      <View style={sheetStyles.colorGrid}>
        {PRESET_COLORS.map((c) => (
          <TouchableOpacity
            key={c}
            onPress={() => onChange(c)}
            style={[sheetStyles.colorSwatch, { backgroundColor: c }, color === c && sheetStyles.colorSwatchSelected]}
            hitSlop={6}
            accessibilityRole="radio"
            accessibilityState={{ selected: color === c }}
            accessibilityLabel={COLOR_NAMES[c] ?? c}
          >
            {color === c && <MaterialIcons name="check" size={16} color="#fff" />}
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}
