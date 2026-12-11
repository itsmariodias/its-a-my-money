import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { MaterialIcons } from '@expo/vector-icons';
import { Text } from '@/shared/components/Themed';
import InfoModal from '@/shared/components/InfoModal';
import { useAccountsDb } from '@/db';
import { useAccountsStore } from '@/features/accounts/useAccountsStore';
import { Snackbar } from 'react-native-snackbar';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { getCurrencyByCode, getCurrencySymbol } from '@/constants/currencies';
import CurrencyPicker from '@/shared/components/CurrencyPicker';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { sheetStyles } from '@/constants/sheetStyles';
import ColorIconPicker, { ACCOUNT_ICONS, PRESET_COLORS } from '@/shared/components/ColorIconPicker';
import type { Account, AccountType } from '@/types';
import SheetFooter from '@/shared/components/SheetFooter';

const SCREEN_HEIGHT = Dimensions.get('window').height;

interface Props {
  isOpen: boolean;
  account: Account | null;
  onClose: () => void;
  onDelete?: () => void;
  deleteDisabled?: boolean;
}

export default function AccountFormSheet({ isOpen, account, onClose, onDelete, deleteDisabled }: Props) {
  const globalCurrency = useSettingsStore((s) => s.currency);

  const accountsDb = useAccountsDb();
  const setAccounts = useAccountsStore((s) => s.setAccounts);

  const [name, setName] = useState('');
  const [initialBalance, setInitialBalance] = useState('0');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [icon, setIcon] = useState<string>(ACCOUNT_ICONS[0]);
  const [accountType, setAccountType] = useState<AccountType>('cash');
  const [currentValue, setCurrentValue] = useState('');
  const [currentValueTouched, setCurrentValueTouched] = useState(false);
  const [currency, setCurrency] = useState<string>(globalCurrency);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const currencySymbol = getCurrencySymbol(currency);

  useEffect(() => {
    if (!isOpen) return;
    if (account) {
      setName(account.name);
      setInitialBalance(String(account.initial_balance));
      setColor(account.color ?? PRESET_COLORS[0]);
      setIcon(account.icon ?? ACCOUNT_ICONS[0]);
      setAccountType(account.account_type ?? 'cash');
      setCurrentValue(account.current_value != null ? String(account.current_value) : '');
      setCurrency(account.currency || globalCurrency);
    } else {
      setName('');
      setInitialBalance('0');
      setColor(PRESET_COLORS[0]);
      setIcon(ACCOUNT_ICONS[0]);
      setAccountType('cash');
      setCurrentValue('');
      setCurrency(globalCurrency);
    }
    setCurrentValueTouched(false);
    setAttempted(false);
    // globalCurrency is intentionally excluded — we read it on open only; a settings change
    // while the sheet is open should not blow away the user's in-progress currency selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, account]);

  const handleSave = async () => {
    setAttempted(true);
    if (!name.trim()) return;
    const balance = parseFloat(initialBalance) || 0;
    const parsedCurrent = currentValue.trim() === '' ? null : parseFloat(currentValue);
    let current_value = accountType === 'investment' && parsedCurrent !== null && !isNaN(parsedCurrent)
      ? parsedCurrent
      : null;

    // When editing an existing investment account and the user bumped the invested amount
    // without touching the market value, shift current_value by the same delta so P&L
    // only reflects market movement, not a bookkeeping edit.
    if (account && account.account_type === 'investment' && accountType === 'investment'
        && !currentValueTouched && current_value !== null) {
      const delta = balance - account.initial_balance;
      if (delta !== 0) current_value = current_value + delta;
    }

    try {
      if (account) {
        await accountsDb.update(account.id, {
          name: name.trim(), initial_balance: balance, currency,
          color, icon, account_type: accountType, current_value,
        });
      } else {
        await accountsDb.insert({
          name: name.trim(), initial_balance: balance, currency,
          color, icon, account_type: accountType, current_value,
        });
      }
      const updated = await accountsDb.getAll();
      setAccounts(updated);
      Snackbar.show({ text: account ? 'Account updated' : 'Account created', duration: Snackbar.LENGTH_SHORT });
      onClose();
    } catch {
      setErrorModal('Failed to save account.');
    }
  };

  const { accentColor, onAccentColor, cardBg: bg, textColor, subColor: subTextColor, inputBg, borderColor } = useAppTheme();

  const sheetTranslateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  // Focused once the sheet has settled. autoFocus fires on mount, before an Android Modal's
  // window has focus, and the keyboard request is dropped.
  const focusOnOpenRef = useRef<TextInput>(null);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      sheetTranslateY.setValue(SCREEN_HEIGHT);
      backdropOpacity.setValue(1);
      Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, tension: 100, friction: 14, overshootClamping: true, restSpeedThreshold: 100, restDisplacementThreshold: 40 }).start(({ finished }) => { if (finished && !account) focusOnOpenRef.current?.focus(); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const triggerCloseRef = useRef(() => {});
  triggerCloseRef.current = () => {
    sheetTranslateY.stopAnimation();
    backdropOpacity.stopAnimation();
    Animated.timing(sheetTranslateY, { toValue: SCREEN_HEIGHT, duration: 220, useNativeDriver: true })
      .start(() => {
        Animated.timing(backdropOpacity, { toValue: 0, duration: 150, useNativeDriver: true })
          .start(() => { onCloseRef.current(); });
      });
  };

  const snapBack = () => {
    Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12, overshootClamping: true, restSpeedThreshold: 100, restDisplacementThreshold: 40 }).start();
  };

  const handlePan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => sheetTranslateY.stopAnimation(),
    onPanResponderMove: (_, g) => {
      if (g.dy > 0) sheetTranslateY.setValue(g.dy);
    },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 0.3) triggerCloseRef.current();
      else snapBack();
    },
    onPanResponderTerminate: () => snapBack(),
  })).current;

  return (
    <>
    <Modal
        visible={isOpen}
        animationType="none"
        transparent
        onRequestClose={() => triggerCloseRef.current()}
      >
        <View style={styles.kvContainer}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdropOpacity }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => triggerCloseRef.current()} accessibilityLabel="Dismiss" accessibilityRole="button" />
          </Animated.View>

          <Animated.View style={[styles.sheet, { backgroundColor: bg, transform: [{ translateY: sheetTranslateY }] }]}>
            <View {...handlePan.panHandlers} style={styles.dragArea}>
              <View style={[styles.handle, { backgroundColor: borderColor }]} accessible={false} />
            </View>

            <View style={styles.header}>
              <Text style={[styles.headerTitle, { color: textColor }]}>
                {account ? 'Edit Account' : 'New Account'}
              </Text>
              <TouchableOpacity onPress={() => triggerCloseRef.current()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                <MaterialIcons name="close" size={24} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
              {/* Type toggle */}
              <Text style={[styles.sectionLabel, { color: subTextColor }]}>Account Type</Text>
              <View style={[styles.typeToggle, { backgroundColor: inputBg }]}>
                <TouchableOpacity
                  style={[styles.typeBtn, accountType === 'cash' && { backgroundColor: accentColor }]}
                  onPress={() => setAccountType('cash')}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: accountType === 'cash' }}
                >
                  <Text style={[styles.typeBtnText, { color: accountType === 'cash' ? onAccentColor : subTextColor }]}>
                    Cash
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, accountType === 'investment' && { backgroundColor: accentColor }]}
                  onPress={() => setAccountType('investment')}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: accountType === 'investment' }}
                >
                  <Text style={[styles.typeBtnText, { color: accountType === 'investment' ? onAccentColor : subTextColor }]}>
                    Investment
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Name */}
              <Text style={[styles.sectionLabel, { color: attempted && !name.trim() ? '#F44336' : subTextColor }]}>
                {attempted && !name.trim() ? 'Account Name — required' : 'Account Name'}
              </Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: inputBg, borderColor: attempted && !name.trim() ? '#F44336' : borderColor, color: textColor }]}
                testID="account-name"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Cash, Bank Account"
                placeholderTextColor={subTextColor}
                returnKeyType="done"
                ref={focusOnOpenRef}
              />

              {attempted && !name.trim() && (
                <Text style={styles.errorText}>Account name is required</Text>
              )}

              {/* Currency */}
              <Text style={[styles.sectionLabel, { color: subTextColor }]}>Currency</Text>
              <TouchableOpacity
                style={[styles.currencyRow, { backgroundColor: inputBg, borderColor }]}
                onPress={() => setCurrencyPickerOpen(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Currency: ${getCurrencyByCode(currency).name}`}
              >
                <Text style={[styles.currencyRowSymbol, { color: textColor }]}>{currencySymbol}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.currencyRowCode, { color: textColor }]}>{currency}</Text>
                  <Text style={[styles.currencyRowName, { color: subTextColor }]}>{getCurrencyByCode(currency).name}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={subTextColor} />
              </TouchableOpacity>

              {/* Initial Balance / Invested */}
              <Text style={[styles.sectionLabel, { color: subTextColor }]}>
                {accountType === 'investment' ? 'Initial Invested' : 'Initial Balance'}
              </Text>
              <View style={[styles.balanceContainer, { backgroundColor: inputBg, borderColor }]}>
                <Text style={[styles.currencySymbol, { color: subTextColor }]}>{currencySymbol}</Text>
                <TextInput
                  style={[styles.amountInput, { color: textColor }]}
                  testID="account-balance"
                  value={initialBalance}
                  onChangeText={setInitialBalance}
                  placeholder="0.00"
                  placeholderTextColor={subTextColor}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>

              {/* Current market value (investment only) */}
              {accountType === 'investment' && (
                <>
                  <Text style={[styles.sectionLabel, { color: subTextColor }]}>Current Market Value</Text>
                  <View style={[styles.balanceContainer, { backgroundColor: inputBg, borderColor }]}>
                    <Text style={[styles.currencySymbol, { color: subTextColor }]}>{currencySymbol}</Text>
                    <TextInput
                      style={[styles.amountInput, { color: textColor }]}
                      testID="account-market-value"
                      value={currentValue}
                      onChangeText={(v) => { setCurrentValue(v); setCurrentValueTouched(true); }}
                      placeholder="0.00"
                      placeholderTextColor={subTextColor}
                      keyboardType="decimal-pad"
                      returnKeyType="done"
                    />
                  </View>
                </>
              )}

              <ColorIconPicker
                color={color}
                icon={icon}
                onColorChange={setColor}
                onIconChange={setIcon}
                icons={ACCOUNT_ICONS}
                layout="large"
              />

              {account && onDelete && (
                <TouchableOpacity
                  style={[styles.deleteBtn, deleteDisabled && { opacity: 0.4 }]}
                  onPress={onDelete}
                  disabled={deleteDisabled}
                  accessibilityRole="button"
                  accessibilityHint="Double tap to permanently delete. This cannot be undone."
                >
                  <Text style={styles.deleteBtnText}>Delete Account</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
            <SheetFooter
              primary={{ label: account ? 'Save Changes' : 'Create Account', onPress: handleSave }}
            />
          </Animated.View>
        </View>
      </Modal>
    <CurrencyPicker
      visible={currencyPickerOpen}
      selectedCode={currency}
      onSelect={(code) => { setCurrency(code); setCurrencyPickerOpen(false); }}
      onClose={() => setCurrencyPickerOpen(false)}
    />
    <InfoModal
      visible={!!errorModal}
      onClose={() => setErrorModal(null)}
      icon="error"
      iconColor="#F44336"
      title="Error"
      message={errorModal ?? ''}
    />
    </>
  );
}

const localStyles = StyleSheet.create({
  balanceContainer: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, marginBottom: 16 },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 16 },
  currencyRowSymbol: { fontSize: 20, fontWeight: '700', width: 28, textAlign: 'center' },
  currencyRowCode: { fontSize: 15, fontWeight: '600' },
  currencyRowName: { fontSize: 12, marginTop: 1 },
});
const styles = { ...sheetStyles, ...localStyles };
