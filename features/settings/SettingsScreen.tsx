import { useCallback, useMemo, useState } from 'react';
import { Snackbar } from 'react-native-snackbar';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { useSQLiteContext } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as LegacyFS from 'expo-file-system/legacy';
import { saveToExportFolder } from '@/shared/saveToExportFolder';
import { Text } from '@/shared/components/Themed';
import DeleteModal from '@/shared/components/DeleteModal';
import InfoModal from '@/shared/components/InfoModal';
import OperationLockModal from '@/shared/components/OperationLockModal';
import { useCategoriesDb, useSettingsDb, useTransactionsDb, useAccountsDb, useResetDb, useTransfersDb, useImportDb, useRecurringDb, useBudgetsDb, useGoalsDb } from '@/db';
import { useBudgetsStore } from '@/features/budgets/useBudgetsStore';
import { useGoalsStore } from '@/features/goals/useGoalsStore';
import { categoriesOfType, useCategoriesStore } from '@/features/transactions/useCategoriesStore';
import type { ExportData } from '@/db';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { useAccountsStore } from '@/features/accounts/useAccountsStore';
import { useTransactionsStore } from '@/features/transactions/useTransactionsStore';
import { useTransfersStore } from '@/features/transfers/useTransfersStore';
import CategoryFormSheet from '@/features/transactions/CategoryFormSheet';
import { NUMBER_FORMATS, getCurrencyByCode } from '@/constants/currencies';
import { DATE_FORMATS, type DateFormatId, isValidDateFormat } from '@/constants/dateFormats';
import CurrencyPicker from '@/shared/components/CurrencyPicker';
import { ACCENT_COLORS, THEMES, isLightColor } from '@/constants/theme';
import type { AccentColor, AppTheme, ResolvedThemeId } from '@/constants/theme';
import type { ThemeId } from '@/constants/theme';
import { useAppTheme } from '@/shared/components/useAppTheme';
import Constants from 'expo-constants';
import type { Category } from '@/types';
import { isValidExport } from './validation';
import { parseMonefyCsv, convertMonefyToExportData } from './monefy';
import { generateExportJson } from './exportData';
import GoogleDriveSection from '@/features/backup/GoogleDriveSection';
import RecurringListScreen from '@/features/recurring/RecurringListScreen';
import BudgetsListScreen from '@/features/budgets/BudgetsListScreen';
import GoalsListScreen from '@/features/goals/GoalsListScreen';
import StatementSheet from '@/features/statements/StatementSheet';
import { useUIStore } from '@/shared/store/useUIStore';
import { todayString } from '@/shared/dates';
import AppIcon from '@/assets/images/icon.svg';

// ─── Category row ─────────────────────────────────────────────────────────────

function CategoryRow({
  category, onEdit, isFirst, isLast,
}: {
  category: Category; onEdit: () => void;
  isFirst: boolean; isLast: boolean;
}) {
  const { cardBg, textColor, subColor, borderColor } = useAppTheme();
  const br = {
    borderTopLeftRadius: isFirst ? 12 : 0, borderTopRightRadius: isFirst ? 12 : 0,
    borderBottomLeftRadius: isLast ? 12 : 0, borderBottomRightRadius: isLast ? 12 : 0,
  };
  return (
    <TouchableOpacity style={[styles.catRowInner, br, { backgroundColor: cardBg }]} onPress={onEdit} activeOpacity={0.7}>
      <View style={[styles.catCircle, { backgroundColor: category.color }]}>
        <MaterialIcons name={(category.icon as any) || 'label'} size={18} color="#fff" />
      </View>
      <Text style={[styles.catName, { color: textColor }]}>{category.name}</Text>
      {!isLast && <View style={[styles.separator, { backgroundColor: borderColor }]} />}
      <MaterialIcons name="chevron-right" size={20} color={subColor} />
    </TouchableOpacity>
  );
}

// ─── Delete confirm modal ─────────────────────────────────────────────────────

function DeleteCategoryModal({
  category, txCount, onCancel, onConfirm,
}: {
  category: Category | null; txCount: number;
  onCancel: () => void; onConfirm: () => void;
}) {
  const { inputBg, textColor, borderColor } = useAppTheme();
  return (
    <DeleteModal
      visible={!!category}
      title="Delete Category?"
      message={
        txCount > 0
          ? `This will also permanently delete ${txCount} transaction${txCount !== 1 ? 's' : ''} linked to this category.`
          : 'This category will be permanently removed.'
      }
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      {category && (
        <View style={[styles.modalChip, { backgroundColor: inputBg, borderColor }]}>
          <View style={[styles.catCircle, { backgroundColor: category.color }]}>
            <MaterialIcons name={(category.icon as any) || 'label'} size={16} color="#fff" />
          </View>
          <Text style={[styles.modalChipText, { color: textColor }]}>{category.name}</Text>
        </View>
      )}
    </DeleteModal>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface SettingsScreenProps {
  /** True while the settings overlay is on screen. */
  isVisible?: boolean;
}

export default function SettingsScreen({ isVisible = true }: SettingsScreenProps) {
  const { isDark, bg, cardBg, inputBg, textColor, subColor, borderColor, accentColor, onAccentColor } = useAppTheme();
  const insets = useSafeAreaInsets();

  const db = useSQLiteContext();
  const settingsDb = useSettingsDb();
  const categoriesDb = useCategoriesDb();
  const transactionsDb = useTransactionsDb();
  const accountsDb = useAccountsDb();
  const resetDb = useResetDb();
  const transfersDb = useTransfersDb();
  const importDb = useImportDb();
  const recurringDb = useRecurringDb();
  const budgetsDb = useBudgetsDb();
  const goalsDb = useGoalsDb();
  const setBudgets = useBudgetsStore((s) => s.setBudgets);
  const setGoals = useGoalsStore((s) => s.setGoals);
  const setCategories = useCategoriesStore((s) => s.setCategories);
  const removeCategory = useCategoriesStore((s) => s.removeCategory);

  const currency = useSettingsStore((s) => s.currency);
  const setCurrency = useSettingsStore((s) => s.setCurrency);
  const accentColorValue = useSettingsStore((s) => s.accentColor);
  const setAccentColor = useSettingsStore((s) => s.setAccentColor);
  const themeId = useSettingsStore((s) => s.themeId);
  const setThemeId = useSettingsStore((s) => s.setThemeId);
  const numberFormat = useSettingsStore((s) => s.numberFormat);
  const setNumberFormat = useSettingsStore((s) => s.setNumberFormat);
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const setDateFormat = useSettingsStore((s) => s.setDateFormat);
  const biometricLock = useSettingsStore((s) => s.biometricLock);
  const setBiometricLock = useSettingsStore((s) => s.setBiometricLock);
  const showPctChange = useSettingsStore((s) => s.showPctChange);
  const setShowPctChange = useSettingsStore((s) => s.setShowPctChange);
  const setAccounts = useAccountsStore((s) => s.setAccounts);
  const setTransactions = useTransactionsStore((s) => s.setTransactions);
  const setTransfers = useTransfersStore((s) => s.setTransfers);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [importConfirmData, setImportConfirmData] = useState<ExportData | null>(null);
  const [importRestoreSettings, setImportRestoreSettings] = useState(true);
  const [infoModal, setInfoModal] = useState<{ icon: string; iconColor: string; title: string; message: string } | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [budgetsOpen, setBudgetsOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [statementOpen, setStatementOpen] = useState(false);
  const [activeType, setActiveType] = useState<'expense' | 'income'>('expense');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);
  const [deleteCatTxCount, setDeleteCatTxCount] = useState(0);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [accentOpen, setAccentOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [dateFormatOpen, setDateFormatOpen] = useState(false);
  const [operationMessage, setOperationMessage] = useState<string | null>(null);

  const allCategories = useCategoriesStore((s) => s.categories);
  const expenseCategories = useMemo(() => categoriesOfType(allCategories, 'expense'), [allCategories]);
  const incomeCategories = useMemo(() => categoriesOfType(allCategories, 'income'), [allCategories]);

  // Re-read after an import or reset replaces the table wholesale.
  const loadCategories = useCallback(async () => {
    setCategories(await categoriesDb.getAll());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCurrencyPicker = () => { setCurrencyPickerOpen(true); };
  const selectCurrency = async (code: string) => {
    await settingsDb.set('currency', code);
    setCurrency(code);
    setCurrencyPickerOpen(false);
  };
  const handleAccentColor = async (ac: AccentColor) => {
    await settingsDb.set('accent_color', ac.color);
    setAccentColor(ac.color);
  };
  const MARIO_THEMES: ThemeId[] = ['mario', 'mario-light', 'auto-mario'];
  const isMarioTheme = MARIO_THEMES.includes(themeId);

  const handleThemeChange = async (id: ThemeId) => {
    await settingsDb.set('theme_id', id);
    setThemeId(id);
    if (MARIO_THEMES.includes(id)) {
      await settingsDb.set('accent_color', '#FFB300');
      setAccentColor('#FFB300');
      setAccentOpen(false);
    }
  };
  const handleNumberFormat = async (format: string) => {
    await settingsDb.set('number_format', format);
    setNumberFormat(format);
  };
  const handleDateFormat = async (format: DateFormatId) => {
    await settingsDb.set('date_format', format);
    setDateFormat(format);
  };

  const handleBiometricToggle = async () => {
    if (!biometricLock) {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      if (!compatible) {
        setInfoModal({ icon: 'fingerprint', iconColor: '#F44336', title: 'Not Available', message: 'Your device does not support biometric authentication.' });
        return;
      }
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!enrolled) {
        setInfoModal({ icon: 'fingerprint', iconColor: '#FFC107', title: 'Not Set Up', message: 'No biometrics enrolled on this device. Set up fingerprint or face recognition in your device settings first.' });
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Verify to enable biometric lock', disableDeviceFallback: false });
      if (!result.success) return;
    }
    const newValue = !biometricLock;
    await settingsDb.set('biometric_lock', String(newValue));
    setBiometricLock(newValue);
  };

  const handlePctChangeToggle = async () => {
    const newValue = !showPctChange;
    await settingsDb.set('show_pct_change', String(newValue));
    setShowPctChange(newValue);
  };

  const handleDeleteCatPress = async (cat: Category) => {
    const result = await categoriesDb.countTransactions(cat.id);
    setDeleteCatTxCount(result?.n ?? 0);
    setDeletingCat(cat);
  };
  const handleDeleteCatCancel = () => { setDeletingCat(null); };
  const handleDeleteCatConfirm = async () => {
    if (!deletingCat) return;
    try {
      await recurringDb.removeByCategory(deletingCat.id);
      await transactionsDb.removeByCategory(deletingCat.id);
      await budgetsDb.removeByCategory(deletingCat.id);
      await categoriesDb.remove(deletingCat.id);
      setBudgets(await budgetsDb.getAll());
      // Goals are not tied to categories, but their splits from the deleted transactions are gone.
      setGoals(await goalsDb.getAll());
    } catch { /* ignore */ }
    setDeletingCat(null);
    removeCategory(deletingCat.id);
    Snackbar.show({ text: 'Category deleted', duration: Snackbar.LENGTH_SHORT });
  };

  const handleExport = async () => {
    setOperationMessage('Exporting…');
    try {
      const data = await generateExportJson(db);
      const filename = `its-a-my-money-${todayString()}.json`;

      if (Platform.OS === 'android') {
        // The overlay hides while the OS folder picker is open
        const result = await saveToExportFolder(
          settingsDb,
          { filename, mimeType: 'application/json', contents: data, encoding: 'utf8' },
          (open) => setOperationMessage(open ? null : 'Exporting…'),
        );
        if (result.status === 'saved') {
          setInfoModal({ icon: 'check-circle', iconColor: '#4CAF50', title: 'Export Successful', message: `Saved to ${result.path}` });
        } else if (result.status === 'failed') {
          setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Export Failed', message: 'Could not save file to the selected folder.' });
        }
      } else {
        const fileUri = `${LegacyFS.cacheDirectory}${filename}`;
        await LegacyFS.writeAsStringAsync(fileUri, data, { encoding: LegacyFS.EncodingType.UTF8 });
        // Dismiss overlay before OS share sheet
        setOperationMessage(null);
        if (await Sharing.isAvailableAsync()) {
          useUIStore.getState().setExternalActivityActive(true);
          await Sharing.shareAsync(fileUri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save backup' });
        } else {
          setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Sharing Unavailable', message: 'Your device does not support sharing files.' });
        }
      }
    } catch {
      useUIStore.getState().setExternalActivityActive(false);
      setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Export Failed', message: 'Could not export data.' });
    } finally {
      setOperationMessage(null);
    }
  };

  const handleImport = async () => {
    try {
      useUIStore.getState().setExternalActivityActive(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'public.json'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const text = await LegacyFS.readAsStringAsync(result.assets[0].uri);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Invalid File', message: 'The selected file is not valid JSON.' });
        return;
      }

      if (!isValidExport(parsed)) {
        setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Invalid Backup', message: 'The file does not appear to be a valid Its a My Money backup.' });
        return;
      }

      setImportRestoreSettings(true);
      setImportConfirmData(parsed);
    } catch {
      useUIStore.getState().setExternalActivityActive(false);
      setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Import Failed', message: 'Could not read the selected file.' });
    }
  };

  const handleMonefyImport = async () => {
    try {
      useUIStore.getState().setExternalActivityActive(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const text = await LegacyFS.readAsStringAsync(result.assets[0].uri);
      const records = parseMonefyCsv(text);

      if (records.length === 0) {
        setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Invalid File', message: 'No records found in the Monefy CSV.' });
        return;
      }

      const exportData = convertMonefyToExportData(records);
      setImportRestoreSettings(false);
      setImportConfirmData(exportData);
    } catch {
      useUIStore.getState().setExternalActivityActive(false);
      setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Import Failed', message: 'Could not read the Monefy CSV file.' });
    }
  };

  const doImport = async (data: ExportData) => {
    setImportConfirmData(null);
    setOperationMessage('Importing…');
    try {
      await importDb.importAll(data);
      // The import gives accounts new ids, which may match the filter's by chance.
      useUIStore.getState().setSelectedAccountId(null);
      const [accs, txns, trfs, bdgs, gls] = await Promise.all([
        accountsDb.getAll(),
        transactionsDb.getAll(),
        transfersDb.getAll(),
        budgetsDb.getAll(),
        goalsDb.getAll(),
      ]);
      setAccounts(accs);
      setTransactions(txns);
      setTransfers(trfs);
      setBudgets(bdgs);
      setGoals(gls);
      if (importRestoreSettings && data.settings) {
        if (data.settings.currency) { await settingsDb.set('currency', data.settings.currency); setCurrency(data.settings.currency); }
        if (data.settings.accent_color) { await settingsDb.set('accent_color', data.settings.accent_color); setAccentColor(data.settings.accent_color); }
        if (data.settings.number_format) { await settingsDb.set('number_format', data.settings.number_format); setNumberFormat(data.settings.number_format); }
        if (data.settings.biometric_lock) { await settingsDb.set('biometric_lock', data.settings.biometric_lock); setBiometricLock(data.settings.biometric_lock === 'true'); }
        if (data.settings.theme_id) { await settingsDb.set('theme_id', data.settings.theme_id); setThemeId(data.settings.theme_id as ThemeId); }
        if (data.settings.show_pct_change) { await settingsDb.set('show_pct_change', data.settings.show_pct_change); setShowPctChange(data.settings.show_pct_change === 'true'); }
        if (data.settings.date_format && isValidDateFormat(data.settings.date_format)) { await settingsDb.set('date_format', data.settings.date_format); setDateFormat(data.settings.date_format); }
      }
      await loadCategories();
      setInfoModal({ icon: 'check-circle', iconColor: '#4CAF50', title: 'Import Successful', message: 'Your data has been restored.' });
    } catch {
      setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Import Failed', message: 'Could not import the backup.' });
    } finally {
      setOperationMessage(null);
    }
  };

  const handleReset = async () => {
    setResetModalOpen(false);
    setOperationMessage('Resetting…');
    try {
      await resetDb.resetAll();
      useUIStore.getState().setSelectedAccountId(null);
      await settingsDb.set('accent_color', '#FFB300');
      const [accs, txns, trfs] = await Promise.all([accountsDb.getAll(), transactionsDb.getAll(), transfersDb.getAll()]);
      setAccounts(accs);
      setTransactions(txns);
      setTransfers(trfs);
      setBudgets([]);
      setGoals([]);
      setCurrency('USD');
      setAccentColor('#FFB300');
      setNumberFormat('en-US');
      setDateFormat('DD/MM/YYYY');
      setBiometricLock(false);
      await loadCategories();
      setInfoModal({ icon: 'check-circle', iconColor: '#4CAF50', title: 'Reset Successful', message: 'All data has been cleared and the app restored to its default state.' });
    } catch {
      setInfoModal({ icon: 'error', iconColor: '#F44336', title: 'Error', message: 'Failed to reset app data.' });
    } finally {
      setOperationMessage(null);
    }
  };

  const displayedCategories = activeType === 'expense' ? expenseCategories : incomeCategories;

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>

        <Text style={[styles.sectionLabel, { color: subColor }]}>Preferences</Text>
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <TouchableOpacity testID="settings-currency" style={styles.row} onPress={openCurrencyPicker} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="attach-money" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Currency</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>{getCurrencyByCode(currency).symbol} · {currency}</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-accent-color" style={styles.row} onPress={() => { if (!isMarioTheme) { setAccentOpen((v) => !v); setFormatOpen(false); setThemeOpen(false); } }} activeOpacity={isMarioTheme ? 1 : 0.7}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="palette" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Accent Color</Text>
            <View style={[styles.accentDot, { backgroundColor: accentColor }]} />
            {isMarioTheme
              ? <MaterialIcons name="lock" size={20} color={subColor} />
              : <MaterialIcons name={accentOpen ? 'expand-less' : 'expand-more'} size={20} color={subColor} />}
          </TouchableOpacity>
          {accentOpen && (
            <View style={[styles.dropdownPanel, { borderTopColor: borderColor }]}>
              <View style={styles.swatchRow}>
                {ACCENT_COLORS.map((ac) => {
                  const isSelected = accentColorValue === ac.color;
                  const checkColor = isLightColor(ac.color) ? '#000' : '#fff';
                  return (
                    <TouchableOpacity key={ac.label} style={[styles.swatch, { backgroundColor: ac.color }]} onPress={() => handleAccentColor(ac)} activeOpacity={0.8}>
                      {isSelected && <MaterialIcons name="check" size={16} color={checkColor} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-theme" style={styles.row} onPress={() => { setThemeOpen((v) => !v); setAccentOpen(false); setFormatOpen(false); }} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="brightness-medium" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Theme</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>
              {themeId === 'auto-mario' ? 'Auto Blue' : themeId === 'auto-bw' ? 'Auto B&W' : THEMES[themeId as ResolvedThemeId].label}
            </Text>
            <MaterialIcons name={themeOpen ? 'expand-less' : 'expand-more'} size={20} color={subColor} />
          </TouchableOpacity>
          {themeOpen && (
            <View style={[styles.dropdownPanel, { borderTopColor: borderColor }]}>
              <View style={styles.themeGrid}>
                {/* Auto cards */}
                {([
                  { id: 'auto-mario', label: 'Auto Blue' },
                  { id: 'auto-bw',    label: 'Auto B&W'  },
                ] as { id: ThemeId; label: string }[]).map(({ id, label }) => {
                  const isSelected = themeId === id;
                  return (
                    <TouchableOpacity
                      key={id}
                      style={[styles.themeCard, { borderColor: isSelected ? accentColor : borderColor, borderWidth: isSelected ? 2 : 1 }]}
                      onPress={() => handleThemeChange(id)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.themePreview, { backgroundColor: inputBg, alignItems: 'center', justifyContent: 'center' }]}>
                        <MaterialIcons name="brightness-auto" size={22} color={isSelected ? accentColor : subColor} />
                      </View>
                      <Text style={[styles.themeLabel, { color: isSelected ? accentColor : subColor }]}>{label}</Text>
                      {isSelected && (
                        <View style={[styles.themeCheck, { backgroundColor: accentColor }]}>
                          <MaterialIcons name="check" size={10} color={onAccentColor} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
                {(Object.values(THEMES) as AppTheme[]).map((t) => {
                  const isSelected = themeId === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.themeCard, { borderColor: isSelected ? accentColor : borderColor, borderWidth: isSelected ? 2 : 1 }]}
                      onPress={() => handleThemeChange(t.id)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.themePreview, { backgroundColor: t.colors.bg }]}>
                        <View style={[styles.themePreviewCard, { backgroundColor: t.colors.cardBg }]} />
                      </View>
                      <Text style={[styles.themeLabel, { color: isSelected ? accentColor : subColor }]}>{t.label}</Text>
                      {isSelected && (
                        <View style={[styles.themeCheck, { backgroundColor: accentColor }]}>
                          <MaterialIcons name="check" size={10} color={onAccentColor} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-number-format" style={styles.row} onPress={() => { setFormatOpen((v) => !v); setAccentOpen(false); setThemeOpen(false); }} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="tag" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Number Format</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>{NUMBER_FORMATS.find((f) => f.id === numberFormat)?.label ?? '1,234.56'}</Text>
            <MaterialIcons name={formatOpen ? 'expand-less' : 'expand-more'} size={20} color={subColor} />
          </TouchableOpacity>
          {formatOpen && (
            <View style={[styles.dropdownPanel, { borderTopColor: borderColor }]}>
              <View style={styles.fmtRow}>
                {NUMBER_FORMATS.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.fmtOption, { borderColor }, numberFormat === f.id && { backgroundColor: accentColor, borderColor: accentColor }]}
                    onPress={() => { handleNumberFormat(f.id); setFormatOpen(false); }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.fmtLabel, { color: numberFormat === f.id ? onAccentColor : textColor }]}>{f.label}</Text>
                    <Text style={[styles.fmtDesc, { color: numberFormat === f.id ? onAccentColor + 'BF' : subColor }]}>{f.description}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-date-format" style={styles.row} onPress={() => { setDateFormatOpen((v) => !v); setFormatOpen(false); setAccentOpen(false); setThemeOpen(false); }} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="calendar-today" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Date Format</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>{DATE_FORMATS.find((f) => f.id === dateFormat)?.label ?? 'DD/MM/YYYY'}</Text>
            <MaterialIcons name={dateFormatOpen ? 'expand-less' : 'expand-more'} size={20} color={subColor} />
          </TouchableOpacity>
          {dateFormatOpen && (
            <View style={[styles.dropdownPanel, { borderTopColor: borderColor }]}>
              <View style={styles.fmtRow}>
                {DATE_FORMATS.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.fmtOption, { borderColor }, dateFormat === f.id && { backgroundColor: accentColor, borderColor: accentColor }]}
                    onPress={() => { handleDateFormat(f.id); setDateFormatOpen(false); }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.fmtLabel, { color: dateFormat === f.id ? onAccentColor : textColor }]}>{f.label}</Text>
                    <Text style={[styles.fmtDesc, { color: dateFormat === f.id ? onAccentColor + 'BF' : subColor }]}>{f.example}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-biometric-lock" style={styles.row} onPress={handleBiometricToggle} activeOpacity={0.7} accessibilityRole="switch" accessibilityState={{ checked: biometricLock }}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="fingerprint" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Biometric Lock</Text>
            <MaterialIcons
              name={biometricLock ? 'toggle-on' : 'toggle-off'}
              size={36}
              color={biometricLock ? accentColor : subColor}
            />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />

          <TouchableOpacity testID="settings-show-pnl" style={styles.row} onPress={handlePctChangeToggle} activeOpacity={0.7} accessibilityRole="switch" accessibilityState={{ checked: showPctChange }}>
            <View style={[styles.rowIcon, { backgroundColor: accentColor + '20' }]}>
              <MaterialIcons name="trending-up" size={20} color={accentColor} />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Show P&L Stats</Text>
            <MaterialIcons
              name={showPctChange ? 'toggle-on' : 'toggle-off'}
              size={36}
              color={showPctChange ? accentColor : subColor}
            />
          </TouchableOpacity>
        </View>

        <GoogleDriveSection
          isDark={isDark}
          cardBg={cardBg}
          textColor={textColor}
          subColor={subColor}
          borderColor={borderColor}
          inputBg={inputBg}
          accentColor={accentColor}
          onRestoreRequest={(data) => {
            setImportRestoreSettings(true);
            setImportConfirmData(data);
          }}
        />

        <Text style={[styles.sectionLabel, { color: subColor }]}>Data</Text>
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <TouchableOpacity testID="settings-categories" style={styles.row} onPress={() => setCatModalOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#FFC10720' }]}>
              <MaterialIcons name="label" size={20} color="#FFC107" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Manage Categories</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-recurring" style={styles.row} onPress={() => setRecurringOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#4CAF5020' }]}>
              <MaterialIcons name="autorenew" size={20} color="#4CAF50" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Recurring Transactions</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-budgets" style={styles.row} onPress={() => setBudgetsOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#3b82f620' }]}>
              <MaterialIcons name="savings" size={20} color="#3b82f6" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Budgets</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-goals" style={styles.row} onPress={() => setGoalsOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#f59e0b20' }]}>
              <MaterialIcons name="flag" size={20} color="#f59e0b" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Goals</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-export-data" style={styles.row} onPress={handleExport} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#4CAF5020' }]}>
              <MaterialIcons name="file-download" size={20} color="#4CAF50" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Export Data</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>JSON</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-export-statement" style={styles.row} onPress={() => setStatementOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#F4433620' }]}>
              <MaterialIcons name="picture-as-pdf" size={20} color="#F44336" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Export Statement</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>PDF</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-import-data" style={styles.row} onPress={handleImport} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#3b82f620' }]}>
              <MaterialIcons name="file-upload" size={20} color="#3b82f6" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Import Data</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>JSON</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
          <View style={[styles.rowDivider, { backgroundColor: borderColor }]} />
          <TouchableOpacity testID="settings-import-monefy" style={styles.row} onPress={handleMonefyImport} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#8b5cf620' }]}>
              <MaterialIcons name="swap-horiz" size={20} color="#8b5cf6" />
            </View>
            <Text style={[styles.rowLabel, { color: textColor }]}>Import from Monefy</Text>
            <Text style={[styles.rowValue, { color: subColor }]}>CSV</Text>
            <MaterialIcons name="chevron-right" size={20} color={subColor} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionLabel, { color: '#F44336' }]}>Danger Zone</Text>
        <View style={[styles.card, { backgroundColor: cardBg, borderColor: '#F4433630' }]}>
          <TouchableOpacity testID="settings-reset" style={styles.row} onPress={() => setResetModalOpen(true)} activeOpacity={0.7}>
            <View style={[styles.rowIcon, { backgroundColor: '#F4433620' }]}>
              <MaterialIcons name="restart-alt" size={20} color="#F44336" />
            </View>
            <Text style={[styles.rowLabel, { color: '#F44336' }]}>Reset All Data</Text>
            <MaterialIcons name="chevron-right" size={20} color="#F44336" />
          </TouchableOpacity>
        </View>

        <View style={styles.appInfo}>
          <AppIcon width={36} height={36} style={styles.appInfoIcon} />
          <Text style={[styles.appName, { color: subColor }]}>It's a My Money!</Text>
          <Text style={[styles.appVersion, { color: subColor }]}>v{Constants.expoConfig?.version}</Text>
          <Text style={[styles.appCredit, { color: subColor }]}>
            by @itsmariodias · vibe coded with Claude Code
          </Text>
        </View>

      </ScrollView>

      {/* Reset modal */}
      <Modal visible={resetModalOpen} animationType="fade" transparent onRequestClose={() => setResetModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setResetModalOpen(false)} />
        <View style={styles.modalCenter} pointerEvents="box-none">
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <View style={[styles.modalIconWrap, { backgroundColor: '#F4433620' }]}>
              <MaterialIcons name="warning" size={32} color="#F44336" />
            </View>
            <Text style={[styles.modalTitle, { color: textColor }]}>Reset All Data?</Text>
            <Text style={[styles.resetWarningText, { color: subColor }]}>
              This will permanently delete all transactions, accounts, and custom categories, and restore the app to its default state.
            </Text>
            <View style={[styles.modalWarn, { backgroundColor: isDark ? '#2d2000' : '#fffbeb' }]}>
              <MaterialIcons name="warning" size={14} color="#FFC107" />
              <Text style={[styles.modalWarnText, { color: '#FFC107' }]}>This cannot be undone.</Text>
            </View>
            <View style={[styles.modalDivider, { backgroundColor: borderColor }]} />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalBtnCancel} onPress={() => setResetModalOpen(false)}>
                <Text style={[styles.modalBtnCancelText, { color: subColor }]}>Cancel</Text>
              </TouchableOpacity>
              <View style={[styles.modalBtnDivider, { backgroundColor: borderColor }]} />
              <TouchableOpacity testID="reset-confirm" style={styles.modalBtnDelete} onPress={handleReset}>
                <Text style={styles.modalBtnDeleteText}>Reset</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Import confirm modal */}
      <Modal visible={!!importConfirmData} animationType="fade" transparent onRequestClose={() => setImportConfirmData(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setImportConfirmData(null)} />
        <View style={styles.modalCenter} pointerEvents="box-none">
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <View style={[styles.modalIconWrap, { backgroundColor: '#3b82f620' }]}>
              <MaterialIcons name="file-upload" size={32} color="#3b82f6" />
            </View>
            <Text style={[styles.modalTitle, { color: textColor }]}>Import Backup?</Text>
            <Text style={[styles.resetWarningText, { color: subColor }]}>
              This will replace all current data with the imported backup.
            </Text>
            {importConfirmData && (
              <View style={[styles.importSummary, { backgroundColor: inputBg }]}>
                <Text style={[styles.importSummaryItem, { color: textColor }]}>
                  {importConfirmData.accounts.length} accounts · {importConfirmData.categories.length} categories
                </Text>
                <Text style={[styles.importSummaryItem, { color: subColor }]}>
                  {importConfirmData.transactions.length} transactions · {importConfirmData.transfers.length} transfers
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.importSettingsRow, { backgroundColor: inputBg }]}
              testID="import-restore-preferences"
              onPress={() => setImportRestoreSettings((v) => !v)}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: importRestoreSettings }}
            >
              <MaterialIcons
                name={importRestoreSettings ? 'check-box' : 'check-box-outline-blank'}
                size={22}
                color={importRestoreSettings ? accentColor : subColor}
              />
              <Text style={[styles.importSettingsLabel, { color: textColor }]}>Restore preferences</Text>
            </TouchableOpacity>
            <View style={[styles.modalWarn, { backgroundColor: isDark ? '#2d2000' : '#fffbeb' }]}>
              <MaterialIcons name="warning" size={14} color="#FFC107" />
              <Text style={[styles.modalWarnText, { color: '#FFC107' }]}>This cannot be undone.</Text>
            </View>
            <View style={[styles.modalDivider, { backgroundColor: borderColor }]} />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalBtnCancel} onPress={() => setImportConfirmData(null)}>
                <Text style={[styles.modalBtnCancelText, { color: subColor }]}>Cancel</Text>
              </TouchableOpacity>
              <View style={[styles.modalBtnDivider, { backgroundColor: borderColor }]} />
              <TouchableOpacity testID="import-confirm" style={styles.modalBtnDelete} onPress={() => importConfirmData && doImport(importConfirmData)}>
                <Text style={styles.modalBtnDeleteText}>Import</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Operation lock overlay — blocks UI during export/import/reset */}
      <OperationLockModal
        visible={operationMessage !== null}
        message={operationMessage ?? ''}
      />

      {/* Info modal (success / error) */}
      <InfoModal
        visible={!!infoModal}
        onClose={() => setInfoModal(null)}
        icon={infoModal?.icon ?? 'info'}
        iconColor={infoModal?.iconColor ?? '#F44336'}
        title={infoModal?.title ?? ''}
        message={infoModal?.message ?? ''}
      />

      {/* Recurring transactions screen */}
      <RecurringListScreen isOpen={recurringOpen} onClose={() => setRecurringOpen(false)} />

      {/* Budgets screen */}
      <BudgetsListScreen isOpen={budgetsOpen} onClose={() => setBudgetsOpen(false)} />

      {/* Goals screen */}
      <GoalsListScreen isOpen={goalsOpen} onClose={() => setGoalsOpen(false)} />

      {/* PDF statement */}
      <StatementSheet isOpen={statementOpen} onClose={() => setStatementOpen(false)} />

      {/* Currency picker */}
      <CurrencyPicker
        visible={currencyPickerOpen}
        selectedCode={currency}
        onSelect={selectCurrency}
        onClose={() => setCurrencyPickerOpen(false)}
      />

      {/* Categories modal */}
      <Modal visible={catModalOpen} animationType="slide" transparent={false} onRequestClose={() => setCatModalOpen(false)}>
        <View style={[styles.fullModal, { backgroundColor: bg }]}>
          <View style={[styles.modalHeader, { backgroundColor: cardBg, borderBottomColor: borderColor, paddingTop: insets.top + 14 }]}>
            <TouchableOpacity onPress={() => setCatModalOpen(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialIcons name="close" size={24} color={subColor} />
            </TouchableOpacity>
            <Text style={[styles.modalHeaderTitle, { color: textColor }]}>Categories</Text>
            <TouchableOpacity onPress={() => { setEditingCat(null); setCatFormOpen(true); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Add category">
              <MaterialIcons name="add" size={26} color={accentColor} />
            </TouchableOpacity>
          </View>
          <View style={[styles.typeTabs, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
            {(['expense', 'income'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.typeTab, activeType === t && { borderBottomColor: accentColor, borderBottomWidth: 2 }]}
                onPress={() => setActiveType(t)}
              >
                <Text style={[styles.typeTabText, { color: activeType === t ? accentColor : subColor }]}>
                  {t === 'expense' ? 'Expense' : 'Income'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView contentContainerStyle={styles.catList}>
            {displayedCategories.length === 0 ? (
              <Text style={[styles.emptyText, { color: subColor }]}>No {activeType} categories yet.</Text>
            ) : (
              displayedCategories.map((cat, idx) => (
                <CategoryRow
                  key={cat.id}
                  category={cat}
                  onEdit={() => { setEditingCat(cat); setCatFormOpen(true); }}
                  isFirst={idx === 0}
                  isLast={idx === displayedCategories.length - 1}
                />
              ))
            )}
          </ScrollView>
        </View>
        <CategoryFormSheet
          isOpen={catFormOpen}
          category={editingCat}
          defaultType={activeType}
          onClose={() => { setCatFormOpen(false); setEditingCat(null); }}
          onDelete={() => {
            const cat = editingCat;
            setCatFormOpen(false);
            setEditingCat(null);
            if (cat) handleDeleteCatPress(cat);
          }}
          deleteDisabled={
            editingCat
              ? (editingCat.type === 'expense' ? expenseCategories : incomeCategories).length <= 1
              : false
          }
        />
        <DeleteCategoryModal
          category={deletingCat}
          txCount={deleteCatTxCount}
          onCancel={handleDeleteCatCancel}
          onConfirm={handleDeleteCatConfirm}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingTop: 20, paddingHorizontal: 16, paddingBottom: 60 },
  sectionLabel: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, marginLeft: 4 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, marginBottom: 24, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  rowValue: { fontSize: 14 },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: 62 },
  appInfo: { alignItems: 'center', marginTop: 12, gap: 2 },
  appInfoIcon: { marginBottom: 2 },
  appName: { fontSize: 15, fontFamily: 'LilitaOne' },
  appVersion: { fontSize: 12 },
  appCredit: { fontSize: 11, marginTop: 2 },
  dropdownPanel: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4, paddingBottom: 4 },
  accentDot: { width: 14, height: 14, borderRadius: 7, marginRight: 2 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  swatch: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  fmtRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  fmtOption: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  fmtLabel: { fontSize: 13, fontWeight: '600' },
  fmtDesc: { fontSize: 11, marginTop: 2 },
  fullModal: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalHeaderTitle: { fontSize: 17, fontWeight: '700' },
  typeTabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  typeTab: { flex: 1, paddingVertical: 13, alignItems: 'center' },
  typeTabText: { fontSize: 14, fontWeight: '600' },
  catList: { padding: 16 },
  emptyText: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  catRowInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 12, marginBottom: 1 },
  catCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  catName: { flex: 1, fontSize: 15, fontWeight: '500' },
  separator: { position: 'absolute', bottom: 0, left: 64, right: 0, height: StyleSheet.hairlineWidth },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  modalCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  modalCard: { width: '100%', borderRadius: 20, overflow: 'hidden', paddingTop: 28, paddingHorizontal: 24 },
  modalIconWrap: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center', marginBottom: 16 },
  resetWarningText: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  modalChip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 12 },
  modalChipText: { fontSize: 14, fontWeight: '500' },
  modalWarn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 8, marginBottom: 16 },
  modalWarnText: { fontSize: 13, fontWeight: '500' },
  modalDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: -24 },
  modalBtns: { flexDirection: 'row' },
  modalBtnCancel: { flex: 1, paddingVertical: 16, alignItems: 'center' },
  modalBtnCancelText: { fontSize: 15, fontWeight: '500' },
  modalBtnDivider: { width: StyleSheet.hairlineWidth },
  modalBtnDelete: { flex: 1, paddingVertical: 16, alignItems: 'center' },
  modalBtnDeleteText: { color: '#F44336', fontSize: 15, fontWeight: '700' },
  importSummary: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, gap: 4 },
  importSummaryItem: { fontSize: 13, textAlign: 'center' },
  importSettingsRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, gap: 8 },
  importSettingsLabel: { fontSize: 14, fontWeight: '500' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  themeCard: { width: '46%', borderRadius: 10, overflow: 'hidden', position: 'relative' },
  themePreview: { height: 48, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 6 },
  themePreviewCard: { width: '60%', height: 20, borderRadius: 4, opacity: 0.9 },
  themeLabel: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 6 },
  themeCheck: { position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
