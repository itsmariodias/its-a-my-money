import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { isCurrentPeriod, navigatePeriod, periodNavLabel, type PeriodMode } from '@/shared/periodUtils';

const MODES: PeriodMode[] = ['day', 'month', 'year'];

interface Props {
  mode: PeriodMode;
  date: Date;
  onChange: (mode: PeriodMode, date: Date) => void;
}

export function PeriodSelector({ mode, date, onChange }: Props) {
  const { accentColor, onAccentColor, textColor, subColor, inputBg: tabBg, borderColor } = useAppTheme();

  // Hidden while the current day, month or year is in view, whichever day inside it is held.
  const showToday = !isCurrentPeriod(mode, date);

  return (
    <View style={[styles.container, { borderTopColor: borderColor }]}>
      {/* Prev / label / next */}
      <View style={styles.nav}>
        <TouchableOpacity
          onPress={() => onChange(mode, navigatePeriod(mode, date, -1))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Previous ${mode}`}
        >
          <MaterialIcons name="chevron-left" size={24} color={textColor} />
        </TouchableOpacity>
        {/* Shrinks rather than pushing the mode tabs off a narrow screen (#68). */}
        <Text style={[styles.label, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {periodNavLabel(mode, date)}
        </Text>
        <TouchableOpacity
          onPress={() => onChange(mode, navigatePeriod(mode, date, 1))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Next ${mode}`}
        >
          <MaterialIcons name="chevron-right" size={24} color={textColor} />
        </TouchableOpacity>
      </View>

      <View style={styles.right}>
        {/* Today button: an icon, so the row fits at 360 dp. Always rendered to avoid layout shift. */}
        <TouchableOpacity
          style={[styles.todayBtn, { borderColor, opacity: showToday ? 1 : 0 }]}
          onPress={() => onChange(mode, new Date())}
          hitSlop={6}
          disabled={!showToday}
          accessibilityRole="button"
          accessibilityLabel="Today"
          accessibilityElementsHidden={!showToday}
          importantForAccessibility={showToday ? 'auto' : 'no-hide-descendants'}
        >
          <MaterialIcons name="today" size={18} color={accentColor} />
        </TouchableOpacity>

        {/* Mode tabs */}
        <View style={[styles.tabs, { backgroundColor: tabBg }]}>
          {MODES.map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.tab, mode === m && { backgroundColor: accentColor }]}
              onPress={() => onChange(m, date)}
              accessibilityRole="radio"
              accessibilityState={{ selected: mode === m }}
            >
              <Text style={[styles.tabText, { color: mode === m ? onAccentColor : subColor }]}>
                {m === 'day' ? 'Day' : m === 'month' ? 'Month' : 'Year'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayBtn: {
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  nav: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
  },
  // Fills the space between the arrows, so they stay put as the label changes length.
  label: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabs: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
  },
  tab: {
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 6,
  },
  tabActive: {},
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
