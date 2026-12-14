import { useCallback, useEffect, useRef, useState } from 'react';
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
import DatePickerField from '@/shared/components/DatePickerField';
import InfoModal from '@/shared/components/InfoModal';
import { Text } from '@/shared/components/Themed';
import AccountCardPicker from '@/shared/components/AccountCardPicker';
import { useTransfersDb } from '@/db';
import { useAccountsStore } from '@/features/accounts/useAccountsStore';
import { defaultAccountId, defaultToAccountId, getAccountCurrency } from '@/features/accounts/currencyUtils';
import { useTransfersStore } from '@/features/transfers/useTransfersStore';
import { notifyThresholdsCrossed, takeSaveSnapshot } from '@/features/transactions/postSaveAlerts';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { useUIStore } from '@/shared/store/useUIStore';
import { Snackbar } from 'react-native-snackbar';
import { getCurrencySymbol } from '@/constants/currencies';
import type { Account } from '@/types';
import { useAppTheme } from '@/shared/components/useAppTheme';
import { todayString } from '@/shared/dates';
import { sheetStyles } from '@/constants/sheetStyles';
import type { TransferWithDetails } from '@/types';
import SheetFooter from '@/shared/components/SheetFooter';

const SCREEN_HEIGHT = Dimensions.get('window').height;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  transfer?: TransferWithDetails | null;
  onDelete?: () => void;
}

export default function TransferSheet({ isOpen, onClose, transfer = null, onDelete }: Props) {

  const accounts = useAccountsStore((s) => s.accounts);
  const addTransfer = useTransfersStore((s) => s.addTransfer);
  const updateTransfer = useTransfersStore((s) => s.updateTransfer);
  const globalCurrency = useSettingsStore((s) => s.currency);

  const transfersDb = useTransfersDb();

  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [fromAccountId, setFromAccountId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayString());
  const [attempted, setAttempted] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const findAccount = (id: number | null): Account | undefined =>
    id != null ? accounts.find((a) => a.id === id) : undefined;
  const fromAccount = findAccount(fromAccountId);
  const toAccount = findAccount(toAccountId);
  const fromCurrency = getAccountCurrency(accounts, fromAccountId, globalCurrency);
  const toCurrency = getAccountCurrency(accounts, toAccountId, globalCurrency);
  const isCrossCurrency = fromAccount != null && toAccount != null && fromCurrency !== toCurrency;
  const fromSymbol = getCurrencySymbol(fromCurrency);
  const toSymbol = getCurrencySymbol(toCurrency);

  useEffect(() => {
    if (!isOpen) return;
    if (transfer) {
      setAmount(String(transfer.amount));
      setToAmount(transfer.to_amount != null ? String(transfer.to_amount) : '');
      setFromAccountId(transfer.from_account_id);
      setToAccountId(transfer.to_account_id);
      setNote(transfer.note ?? '');
      setDate(transfer.date);
    } else {
      setAmount('');
      setToAmount('');
      const filteredAccountId = useUIStore.getState().selectedAccountId;
      const defaultFromId = filteredAccountId ?? defaultAccountId(accounts, globalCurrency);
      setFromAccountId(defaultFromId);
      setToAccountId(defaultToAccountId(accounts, defaultFromId));
      setNote('');
      setDate(todayString());
    }
    setAttempted(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, transfer]);

  const saveTransfer = useCallback(async (parsedAmount: number, parsedToAmount: number | null) => {
    if (transfer) {
      await transfersDb.update(transfer.id, {
        amount: parsedAmount,
        to_amount: parsedToAmount,
        from_account_id: fromAccountId!,
        to_account_id: toAccountId!,
        note: note.trim() || null,
        date,
      });
      const updated = await transfersDb.getById(transfer.id);
      if (updated) updateTransfer(updated);
    } else {
      const result = await transfersDb.insert({
        amount: parsedAmount,
        to_amount: parsedToAmount,
        from_account_id: fromAccountId!,
        to_account_id: toAccountId!,
        note: note.trim() || null,
        date,
        recurring_transaction_id: null,
      });
      const t = await transfersDb.getById(result.lastInsertRowId);
      if (t) addTransfer(t);
    }
  }, [transfer, fromAccountId, toAccountId, note, date, transfersDb, updateTransfer, addTransfer]);

  // Returns [fromAmount, toAmountOrNull] when valid, or null otherwise.
  const parseAmounts = (): [number, number | null] | null => {
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) return null;
    if (!isCrossCurrency) return [parsedAmount, null];
    const parsedTo = parseFloat(toAmount);
    if (!parsedTo || parsedTo <= 0) return null;
    return [parsedAmount, parsedTo];
  };

  const handleSave = useCallback(async () => {
    setAttempted(true);
    const parsed = parseAmounts();
    if (!parsed || !fromAccountId || !toAccountId || fromAccountId === toAccountId) return;
    try {
      const before = takeSaveSnapshot();
      await saveTransfer(parsed[0], parsed[1]);
      notifyThresholdsCrossed(before, takeSaveSnapshot(), accounts);
      Snackbar.show({ text: transfer ? 'Transfer updated' : 'Transfer saved', duration: Snackbar.LENGTH_SHORT });
      triggerCloseRef.current();
    } catch {
      setErrorModal('Failed to save transfer.');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, toAmount, fromAccountId, toAccountId, isCrossCurrency, saveTransfer, transfer, accounts]);

  const handleSaveAndContinue = useCallback(async () => {
    setAttempted(true);
    const parsed = parseAmounts();
    if (!parsed || !fromAccountId || !toAccountId || fromAccountId === toAccountId) return;
    try {
      const before = takeSaveSnapshot();
      await saveTransfer(parsed[0], parsed[1]);
      notifyThresholdsCrossed(before, takeSaveSnapshot(), accounts);
      Snackbar.show({ text: transfer ? 'Transfer updated' : 'Transfer saved', duration: Snackbar.LENGTH_SHORT });
      setAmount('');
      setToAmount('');
      setNote('');
      setAttempted(false);
    } catch {
      setErrorModal('Failed to save transfer.');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, toAmount, fromAccountId, toAccountId, isCrossCurrency, saveTransfer, transfer, accounts]);

  const { cardBg: bg, textColor, subColor: subTextColor, inputBg, borderColor } = useAppTheme();

  const sheetTranslateY = useRef(new Animated.Value(600)).current;
  // Focused once the sheet has settled. autoFocus fires on mount, before an Android Modal's
  // window has focus, and the keyboard request is dropped.
  const focusOnOpenRef = useRef<TextInput>(null);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      sheetTranslateY.setValue(600);
      backdropOpacity.setValue(1);
      Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, tension: 100, friction: 14, overshootClamping: true, restSpeedThreshold: 100, restDisplacementThreshold: 40 }).start(({ finished }) => { if (finished && !transfer) focusOnOpenRef.current?.focus(); });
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
      if (g.dy > 120 || g.vy > 0.3) {
        triggerCloseRef.current();
      } else {
        snapBack();
      }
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

        <Animated.View
          style={[styles.sheet, { backgroundColor: bg, transform: [{ translateY: sheetTranslateY }] }]}
        >
          <View {...handlePan.panHandlers} style={styles.dragArea}>
            <View style={[styles.handle, { backgroundColor: borderColor }]} accessible={false} />
          </View>

          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: textColor }]}>
              {transfer ? 'Edit Transfer' : 'New Transfer'}
            </Text>
            <TouchableOpacity onPress={() => triggerCloseRef.current()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialIcons name="close" size={24} color={subTextColor} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
          >
            {/* Amount sent (from source) */}
            {isCrossCurrency && (
              <Text style={[styles.sectionLabel, { color: subTextColor }]}>Amount sent ({fromCurrency})</Text>
            )}
            <View style={[styles.amountContainer, { backgroundColor: inputBg, borderColor: attempted && (!parseFloat(amount) || parseFloat(amount) <= 0) ? '#F44336' : borderColor }]}>
              <Text style={[styles.currencySymbol, { color: subTextColor }]}>{fromSymbol}</Text>
              <TextInput
                style={[styles.amountInput, { color: textColor }]}
                testID="transfer-amount"
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={subTextColor}
                keyboardType="decimal-pad"
                returnKeyType="done"
                ref={focusOnOpenRef}
              />
            </View>
            {attempted && (!parseFloat(amount) || parseFloat(amount) <= 0) && (
              <Text style={styles.errorText}>Enter a valid amount greater than 0</Text>
            )}

            {/* Amount received (cross-currency only) */}
            {isCrossCurrency && (
              <>
                <Text style={[styles.sectionLabel, { color: subTextColor }]}>Amount received ({toCurrency})</Text>
                <View style={[styles.amountContainer, { backgroundColor: inputBg, borderColor: attempted && (!parseFloat(toAmount) || parseFloat(toAmount) <= 0) ? '#F44336' : borderColor }]}>
                  <Text style={[styles.currencySymbol, { color: subTextColor }]}>{toSymbol}</Text>
                  <TextInput
                    style={[styles.amountInput, { color: textColor }]}
                    testID="transfer-received-amount"
                    value={toAmount}
                    onChangeText={setToAmount}
                    placeholder="0.00"
                    placeholderTextColor={subTextColor}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                  />
                </View>
                {attempted && (!parseFloat(toAmount) || parseFloat(toAmount) <= 0) && (
                  <Text style={styles.errorText}>Enter the amount received in {toCurrency}</Text>
                )}
              </>
            )}

            {/* From account */}
            <Text style={[styles.sectionLabel, { color: subTextColor }]}>From</Text>
            <AccountCardPicker
              accounts={accounts}
              selectedId={fromAccountId}
              testID="transfer-from"
              onSelect={(id) => {
                if (id === toAccountId) {
                  setToAccountId(fromAccountId);
                  setFromAccountId(id);
                } else {
                  setFromAccountId(id);
                }
              }}
            />

            {/* To account */}
            <Text style={[styles.sectionLabel, { color: subTextColor }]}>To</Text>
            <AccountCardPicker
              accounts={accounts}
              selectedId={toAccountId}
              testID="transfer-to"
              onSelect={(id) => {
                if (id === fromAccountId) {
                  setFromAccountId(toAccountId);
                  setToAccountId(id);
                } else {
                  setToAccountId(id);
                }
              }}
            />
            {attempted && fromAccountId === toAccountId && (
              <Text style={styles.errorText}>From and To accounts must be different</Text>
            )}

            {/* Date */}
            <Text style={[styles.sectionLabel, { color: subTextColor }]}>Date</Text>
            <DatePickerField testID="transfer-date" date={date} onChange={setDate} />

            {/* Note */}
            <Text style={[styles.sectionLabel, { color: subTextColor }]}>Note (optional)</Text>
            <TextInput
              style={[styles.noteInput, { backgroundColor: inputBg, borderColor, color: textColor, fontSize: 15 }]}
              testID="transfer-note"
              value={note}
              onChangeText={setNote}
              placeholder="Add a note..."
              placeholderTextColor={subTextColor}
              returnKeyType="done"
            />

            {transfer && onDelete && (
              <TouchableOpacity style={styles.deleteBtn} onPress={onDelete} accessibilityRole="button" accessibilityHint="Double tap to permanently delete. This cannot be undone.">
                <Text style={styles.deleteBtnText}>Delete Transfer</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
          <SheetFooter
            primary={{ label: transfer ? 'Save Changes' : 'Save Transfer', onPress: handleSave }}
            secondary={transfer ? null : { label: 'Save & Add Another', onPress: handleSaveAndContinue }}
          />
        </Animated.View>
      </View>
    </Modal>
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

const styles = sheetStyles;
