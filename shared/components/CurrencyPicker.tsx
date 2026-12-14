import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import SearchModal from '@/shared/components/SearchModal';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { CURRENCIES } from '@/constants/currencies';

interface Props {
  visible: boolean;
  selectedCode: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

export default function CurrencyPicker({ visible, selectedCode, onSelect, onClose }: Props) {
  const { accentColor, textColor, subColor, borderColor, inputBg } = useAppTheme();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CURRENCIES;
    return CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [search]);

  const handleSelect = (code: string) => {
    onSelect(code);
    setSearch('');
  };

  const handleClose = () => {
    setSearch('');
    onClose();
  };

  return (
    <SearchModal
      visible={visible}
      title="Currency"
      search={search}
      onSearchChange={setSearch}
      placeholder="Search currencies…"
      onClose={handleClose}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        {filtered.map((c) => {
          const isSelected = c.code === selectedCode;
          return (
            <TouchableOpacity
              key={c.code}
              style={[styles.currencyRow, { borderBottomColor: borderColor }]}
              onPress={() => handleSelect(c.code)}
              activeOpacity={0.7}
            >
              <View style={[styles.currencySymbolBadge, { backgroundColor: isSelected ? accentColor + '20' : inputBg }]}>
                <Text style={[styles.currencySymbolText, { color: isSelected ? accentColor : textColor }]}>{c.symbol}</Text>
              </View>
              <View style={styles.currencyInfo}>
                <Text style={[styles.currencyCode, { color: isSelected ? accentColor : textColor }]}>{c.code}</Text>
                <Text style={[styles.currencyName, { color: subColor }]}>{c.name}</Text>
              </View>
              {isSelected && <MaterialIcons name="check" size={20} color={accentColor} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SearchModal>
  );
}

const styles = StyleSheet.create({
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  currencySymbolBadge: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  currencySymbolText: { fontSize: 16, fontWeight: '700' },
  currencyInfo: { flex: 1 },
  currencyCode: { fontSize: 15, fontWeight: '600' },
  currencyName: { fontSize: 12, marginTop: 1 },
});
