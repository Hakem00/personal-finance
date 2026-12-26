import {
  deleteSetting,
  getAllSettings,
  saveSetting,
} from '../db/repositories/settings';

import { countRecords, getAllRecords } from '../db/operations';

import type { AttachmentRecord } from '../db/schema';

export type CurrencySymbol = '฿' | '$' | '€' | '¥';
export type DefaultTransactionType = 'expense' | 'income';
export type BackupReminderDays = 0 | 7 | 14 | 30;

export interface AppSettings {
  profileName: string;
  currencySymbol: CurrencySymbol;
  showDecimals: boolean;
  hideBalances: boolean;
  defaultTransactionType: DefaultTransactionType;
  backupReminderDays: BackupReminderDays;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  profileName: 'Personal Finance & Life Notes',
  currencySymbol: '฿',
  showDecimals: true,
  hideBalances: false,
  defaultTransactionType: 'expense',
  backupReminderDays: 7,
};

const SETTING_KEYS = {
  profileName: 'profileName',
  currencySymbol: 'currencySymbol',
  showDecimals: 'showDecimals',
  hideBalances: 'hideBalances',
  defaultTransactionType: 'defaultTransactionType',
  backupReminderDays: 'backupReminderDays',
} as const;

const VALID_CURRENCIES: CurrencySymbol[] = ['฿', '$', '€', '¥'];
const VALID_REMINDER_DAYS: BackupReminderDays[] = [0, 7, 14, 30];

export interface StorageOverview {
  transactionsCount: number;
  liabilitiesCount: number;
  investmentsCount: number;
  savingsGoalsCount: number;
  emergencyFundTransactionsCount: number;
  notesCount: number;
  agileWorksCount: number;
  agileSprintsCount: number;
  attachmentsCount: number;
  attachmentsBytes: number;
  estimatedUsageBytes: number | null;
  estimatedQuotaBytes: number | null;
}

/**
 * Load all application settings with safe defaults.
 */
export async function getAppSettings(): Promise<AppSettings> {
  const records = await getAllSettings();
  const map: Record<string, string> = {};

  for (const record of records) {
    map[record.key] = record.value;
  }

  const profileName =
    map[SETTING_KEYS.profileName]?.trim() || DEFAULT_APP_SETTINGS.profileName;

  const rawCurrency = map[SETTING_KEYS.currencySymbol] as
    | CurrencySymbol
    | undefined;
  const currencySymbol =
    rawCurrency && VALID_CURRENCIES.includes(rawCurrency)
      ? rawCurrency
      : DEFAULT_APP_SETTINGS.currencySymbol;

  const showDecimals =
    map[SETTING_KEYS.showDecimals] === undefined
      ? DEFAULT_APP_SETTINGS.showDecimals
      : map[SETTING_KEYS.showDecimals] !== 'false';

  const hideBalances =
    map[SETTING_KEYS.hideBalances] === undefined
      ? DEFAULT_APP_SETTINGS.hideBalances
      : map[SETTING_KEYS.hideBalances] === 'true';

  const rawDefaultTx = map[SETTING_KEYS.defaultTransactionType];
  const defaultTransactionType: DefaultTransactionType =
    rawDefaultTx === 'income' || rawDefaultTx === 'expense'
      ? rawDefaultTx
      : DEFAULT_APP_SETTINGS.defaultTransactionType;

  const parsedDays = Number.parseInt(
    map[SETTING_KEYS.backupReminderDays] ?? '',
    10,
  ) as BackupReminderDays;
  const backupReminderDays: BackupReminderDays = VALID_REMINDER_DAYS.includes(
    parsedDays,
  )
    ? parsedDays
    : DEFAULT_APP_SETTINGS.backupReminderDays;

  return {
    profileName,
    currencySymbol,
    showDecimals,
    hideBalances,
    defaultTransactionType,
    backupReminderDays,
  };
}

/**
 * Update one or more application settings in IndexedDB.
 */
export async function updateAppSettings(
  updates: Partial<AppSettings>,
): Promise<AppSettings> {
  if (updates.profileName !== undefined) {
    const clean = updates.profileName.trim() || DEFAULT_APP_SETTINGS.profileName;
    await saveSetting({ key: SETTING_KEYS.profileName, value: clean });
  }

  if (updates.currencySymbol !== undefined) {
    if (!VALID_CURRENCIES.includes(updates.currencySymbol)) {
      throw new Error('สัญลักษณ์สกุลเงินไม่ถูกต้อง');
    }
    await saveSetting({
      key: SETTING_KEYS.currencySymbol,
      value: updates.currencySymbol,
    });
  }

  if (updates.showDecimals !== undefined) {
    await saveSetting({
      key: SETTING_KEYS.showDecimals,
      value: updates.showDecimals ? 'true' : 'false',
    });
  }

  if (updates.hideBalances !== undefined) {
    await saveSetting({
      key: SETTING_KEYS.hideBalances,
      value: updates.hideBalances ? 'true' : 'false',
    });
  }

  if (updates.defaultTransactionType !== undefined) {
    if (
      updates.defaultTransactionType !== 'expense' &&
      updates.defaultTransactionType !== 'income'
    ) {
      throw new Error('ประเภทรายการเริ่มต้นไม่ถูกต้อง');
    }
    await saveSetting({
      key: SETTING_KEYS.defaultTransactionType,
      value: updates.defaultTransactionType,
    });
  }

  if (updates.backupReminderDays !== undefined) {
    if (!VALID_REMINDER_DAYS.includes(updates.backupReminderDays)) {
      throw new Error('รอบแจ้งเตือนการสำรองข้อมูลไม่ถูกต้อง');
    }
    await saveSetting({
      key: SETTING_KEYS.backupReminderDays,
      value: String(updates.backupReminderDays),
    });
  }

  return getAppSettings();
}

/**
 * Reset only application settings back to defaults.
 * Does NOT modify or delete any financial, note, agile, or attachment records.
 */
export async function resetAppSettings(): Promise<AppSettings> {
  const keys = Object.values(SETTING_KEYS);
  for (const key of keys) {
    await deleteSetting(key);
  }
  return { ...DEFAULT_APP_SETTINGS };
}

/**
 * Read local IndexedDB record counts and browser storage estimate (100% on-device).
 */
export async function getStorageOverview(): Promise<StorageOverview> {
  const [
    transactionsCount,
    liabilitiesCount,
    investmentsCount,
    savingsGoalsCount,
    emergencyFundTransactionsCount,
    notesCount,
    agileWorksCount,
    agileSprintsCount,
    attachments,
  ] = await Promise.all([
    countRecords('transactions'),
    countRecords('liabilities'),
    countRecords('investments'),
    countRecords('savingsGoals'),
    countRecords('emergencyFundTransactions'),
    countRecords('notes'),
    countRecords('agileWorks'),
    countRecords('agileSprints'),
    getAllRecords<AttachmentRecord>('attachments'),
  ]);

  let attachmentsBytes = 0;
  for (const att of attachments) {
    if (Number.isFinite(att.size) && att.size > 0) {
      attachmentsBytes += att.size;
    }
  }

  let estimatedUsageBytes: number | null = null;
  let estimatedQuotaBytes: number | null = null;

  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.estimate === 'function'
  ) {
    try {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number') {
        estimatedUsageBytes = estimate.usage;
      }
      if (typeof estimate.quota === 'number') {
        estimatedQuotaBytes = estimate.quota;
      }
    } catch {
      // Storage estimate is optional across browsers.
    }
  }

  return {
    transactionsCount,
    liabilitiesCount,
    investmentsCount,
    savingsGoalsCount,
    emergencyFundTransactionsCount,
    notesCount,
    agileWorksCount,
    agileSprintsCount,
    attachmentsCount: attachments.length,
    attachmentsBytes,
    estimatedUsageBytes,
    estimatedQuotaBytes,
  };
}
