import { getAllRecords, getRecord, putRecord } from '../db/operations';
import {
  DATABASE_NAME,
  DATABASE_VERSION,
  STORE_SCHEMA,
  type AppMetaRecord,
  type AttachmentOwnerType,
  type AttachmentRecord,
  type StoreName,
} from '../db/schema';
import { runDatabaseTransaction } from '../db/transactions';

export const BACKUP_APP_ID = 'personal-finance-life-notes';
export const BACKUP_FORMAT_VERSION = 1;

const ALL_STORE_NAMES = Object.keys(STORE_SCHEMA) as StoreName[];

const REQUIRED_CORE_STORES: StoreName[] = [
  'categories',
  'transactions',
  'liabilities',
  'investments',
  'savingsGoals',
  'emergencyFund',
  'notes',
  'settings',
  'attachments',
];

const VALID_ATTACHMENT_OWNERS: AttachmentOwnerType[] = [
  'transaction',
  'note',
  'diary',
  'liabilityPayment',
  'investment',
];

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const UNSAFE_ATTACHMENT_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'image/svg+xml',
]);

type MonetaryRuleKind = 'positive' | 'nonNegative' | 'nullablePositive';

const MONETARY_STORE_RULES: Partial<
  Record<StoreName, { field: string; rule: MonetaryRuleKind }[]>
> = {
  transactions: [{ field: 'amount', rule: 'positive' }],
  liabilities: [
    { field: 'initialAmount', rule: 'positive' },
    { field: 'principalAmount', rule: 'nullablePositive' },
  ],
  liabilityPayments: [{ field: 'amount', rule: 'positive' }],
  investmentContributions: [
    { field: 'amount', rule: 'nonNegative' },
    { field: 'saleAmount', rule: 'nullablePositive' },
    { field: 'otherExpenses', rule: 'nonNegative' },
  ],
  investmentBusinessRounds: [
    { field: 'costAmount', rule: 'nonNegative' },
    { field: 'revenueAmount', rule: 'nonNegative' },
    { field: 'otherExpenses', rule: 'nonNegative' },
  ],
  savingsGoals: [{ field: 'targetAmount', rule: 'positive' }],
  savingsContributions: [{ field: 'amount', rule: 'positive' }],
  emergencyFund: [{ field: 'targetAmount', rule: 'positive' }],
  emergencyFundTransactions: [{ field: 'amount', rule: 'positive' }],
};

function hasForbiddenKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeys(item));
  }

  if (typeof value === 'object' && value !== null) {
    const keys = Object.keys(value as Record<string, unknown>);
    for (const key of keys) {
      if (FORBIDDEN_JSON_KEYS.has(key)) {
        return true;
      }
      if (hasForbiddenKeys((value as Record<string, unknown>)[key])) {
        return true;
      }
    }
  }

  return false;
}

function sanitizeJsonValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item)) as unknown as T;
  }

  if (typeof value === 'object' && value !== null) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_JSON_KEYS.has(key)) continue;
      clean[key] = sanitizeJsonValue(val);
    }
    return clean as T;
  }

  return value;
}

function isValidSatangValue(value: unknown, rule: MonetaryRuleKind): boolean {
  if (rule === 'nullablePositive' && (value === null || value === undefined)) {
    return true;
  }

  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    return false;
  }

  if (rule === 'nonNegative') {
    return value >= 0;
  }

  return value > 0;
}

function sanitizeAttachmentMimeType(
  rawMimeType: string,
  warnings: string[],
  fileName: string,
): string {
  const normalized = rawMimeType.trim().toLowerCase().split(';')[0].trim();

  if (
    !normalized ||
    /[\r\n\0]/.test(normalized) ||
    UNSAFE_ATTACHMENT_MIME_TYPES.has(normalized)
  ) {
    warnings.push(
      `ไฟล์แนบ "${fileName}" มีชนิดไฟล์ (${rawMimeType}) ที่ปรับเป็น application/octet-stream เพื่อความปลอดภัย`,
    );
    return 'application/octet-stream';
  }

  return normalized;
}

export interface SerializedAttachmentRecord {
  id?: number;
  ownerType: AttachmentOwnerType;
  ownerId: number;
  fileName: string;
  mimeType: string;
  size: number;
  dataBase64: string;
  createdAt: string;
}

export interface BackupPayload {
  app: typeof BACKUP_APP_ID;
  backupFormatVersion: typeof BACKUP_FORMAT_VERSION;
  databaseName: string;
  databaseVersion: number;
  exportedAt: string;
  stores: Record<StoreName, unknown[]>;
  checksum: string;
}

export interface BackupSummaryCounts {
  transactions: number;
  categories: number;
  liabilities: number;
  liabilityPayments: number;
  investments: number;
  savingsGoals: number;
  emergencyFundTransactions: number;
  notes: number;
  noteCategories: number;
  agileWorks: number;
  agileSprints: number;
  settings: number;
  attachments: number;
  attachmentsBytes: number;
  totalRecords: number;
}

export interface ExportBackupResult {
  fileName: string;
  jsonText: string;
  byteSize: number;
  exportedAt: string;
  summary: BackupSummaryCounts;
}

export interface PreparedBackupRestore {
  exportedAt: string;
  databaseVersion: number;
  stores: Record<StoreName, unknown[]>;
  summary: BackupSummaryCounts;
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  prepared: PreparedBackupRestore | null;
}

export interface BackupStatus {
  lastBackupAt: string | null;
  lastRestoredAt: string | null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deterministic 64-bit FNV-1a checksum (two 32-bit lanes) in hex.
 * Works identically across HTTP, HTTPS, localhost, and offline PWAs without WebCrypto restrictions.
 */
function computeChecksum(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 ^= code & 0xff;
    h1 = Math.imul(h1, 0x01000193);

    h2 ^= (code >>> 8) ^ (code & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv1a:${hex1}${hex2}`;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let chunkStr = '';
    for (let j = 0; j < sub.length; j += 1) {
      chunkStr += String.fromCharCode(sub[j]);
    }
    parts.push(chunkStr);
  }

  return btoa(parts.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    return uint8ArrayToBase64(new Uint8Array(buffer));
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('ไม่สามารถอ่านข้อมูลไฟล์แนบได้'));
        return;
      }
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านข้อมูลไฟล์แนบได้'));
    reader.readAsDataURL(blob);
  });
}

function formatBackupFileName(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `pfn-backup-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

function buildSummaryCounts(
  stores: Record<StoreName, unknown[]>,
  attachmentsBytes: number,
): BackupSummaryCounts {
  let totalRecords = 0;
  for (const storeName of ALL_STORE_NAMES) {
    totalRecords += stores[storeName]?.length ?? 0;
  }

  return {
    transactions: stores.transactions.length,
    categories: stores.categories.length,
    liabilities: stores.liabilities.length,
    liabilityPayments: stores.liabilityPayments.length,
    investments: stores.investments.length,
    savingsGoals: stores.savingsGoals.length,
    emergencyFundTransactions: stores.emergencyFundTransactions.length,
    notes: stores.notes.length,
    noteCategories: stores.noteCategories.length,
    agileWorks: stores.agileWorks.length,
    agileSprints: stores.agileSprints.length,
    settings: stores.settings.length,
    attachments: stores.attachments.length,
    attachmentsBytes,
    totalRecords,
  };
}

/**
 * Read last backup and last restore timestamps from appMeta.
 */
export async function getBackupStatus(): Promise<BackupStatus> {
  const [backupMeta, restoreMeta] = await Promise.all([
    getRecord<AppMetaRecord>('appMeta', 'lastBackupAt'),
    getRecord<AppMetaRecord>('appMeta', 'lastRestoredAt'),
  ]);

  return {
    lastBackupAt: backupMeta?.value ?? null,
    lastRestoredAt: restoreMeta?.value ?? null,
  };
}

/**
 * Export the entire local IndexedDB database (including binary attachments as Base64)
 * into a validated, portable JSON backup file for transferring between devices.
 */
export async function exportFullBackup(): Promise<ExportBackupResult> {
  const nowDate = new Date();
  const exportedAt = nowDate.toISOString();

  const stores = {} as Record<StoreName, unknown[]>;
  let attachmentsBytes = 0;

  for (const storeName of ALL_STORE_NAMES) {
    if (storeName === 'attachments') {
      const rawAttachments = await getAllRecords<AttachmentRecord>('attachments');
      const serialized: SerializedAttachmentRecord[] = [];

      for (const att of rawAttachments) {
        if (!(att.blob instanceof Blob) || att.blob.size <= 0) {
          continue;
        }

        const dataBase64 = await blobToBase64(att.blob);
        attachmentsBytes += att.blob.size;

        serialized.push({
          id: att.id,
          ownerType: att.ownerType,
          ownerId: att.ownerId,
          fileName: att.fileName,
          mimeType: att.mimeType,
          size: att.blob.size,
          dataBase64,
          createdAt: att.createdAt,
        });
      }

      stores.attachments = serialized;
    } else {
      stores[storeName] = await getAllRecords<unknown>(storeName);
    }
  }

  const storesJson = JSON.stringify(stores);
  const checksum = computeChecksum(storesJson);

  const payload: BackupPayload = {
    app: BACKUP_APP_ID,
    backupFormatVersion: BACKUP_FORMAT_VERSION,
    databaseName: DATABASE_NAME,
    databaseVersion: DATABASE_VERSION,
    exportedAt,
    stores,
    checksum,
  };

  const jsonText = JSON.stringify(payload, null, 2);
  const byteSize = new Blob([jsonText]).size;

  // Record lastBackupAt in local device metadata.
  await putRecord<AppMetaRecord>('appMeta', {
    key: 'lastBackupAt',
    value: exportedAt,
    updatedAt: exportedAt,
  });

  return {
    fileName: formatBackupFileName(nowDate),
    jsonText,
    byteSize,
    exportedAt,
    summary: buildSummaryCounts(stores, attachmentsBytes),
  };
}

/**
 * Strictly validate a backup JSON file BEFORE modifying any data in IndexedDB.
 * Also decodes and verifies every attachment Blob upfront so restore never fails halfway.
 */
export function validateBackupJson(rawText: string): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawText || !rawText.trim()) {
    return {
      valid: false,
      errors: ['ไฟล์สำรองว่างเปล่า ไม่มีข้อมูล'],
      warnings,
      prepared: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      errors: ['ไฟล์ไม่ใช่รูปแบบ JSON ที่ถูกต้อง หรือไฟล์อาจเสียหาย'],
      warnings,
      prepared: null,
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      errors: ['โครงสร้างไฟล์สำรองไม่ถูกต้อง'],
      warnings,
      prepared: null,
    };
  }

  if (hasForbiddenKeys(parsed)) {
    return {
      valid: false,
      errors: [
        'ตรวจพบคีย์ที่ไม่ปลอดภัยในไฟล์สำรอง (__proto__ / constructor / prototype) ระบบยกเลิกการนำเข้าเพื่อความปลอดภัย',
      ],
      warnings,
      prepared: null,
    };
  }

  if (parsed.app !== BACKUP_APP_ID) {
    errors.push(
      'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอป Personal Finance & Life Notes',
    );
  }

  if (parsed.backupFormatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push(
      `เวอร์ชันรูปแบบไฟล์สำรองไม่รองรับ (${String(parsed.backupFormatVersion ?? 'ไม่ระบุ')})`,
    );
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' &&
    !Number.isNaN(Date.parse(parsed.exportedAt))
      ? parsed.exportedAt
      : null;

  if (!exportedAt) {
    errors.push('ไม่พบวันเวลาที่สำรองข้อมูล (exportedAt) ที่ถูกต้อง');
  }

  const databaseVersion =
    typeof parsed.databaseVersion === 'number' &&
    Number.isSafeInteger(parsed.databaseVersion) &&
    parsed.databaseVersion > 0
      ? parsed.databaseVersion
      : null;

  if (databaseVersion === null) {
    errors.push('ไม่พบหมายเลขเวอร์ชันฐานข้อมูล (databaseVersion) ที่ถูกต้อง');
  } else if (databaseVersion > DATABASE_VERSION) {
    errors.push(
      `ไฟล์สำรองนี้สร้างจากแอปเวอร์ชันใหม่กว่า (DB v${databaseVersion}) กรุณาอัปเดตแอปก่อนนำเข้า`,
    );
  }

  if (!isPlainObject(parsed.stores)) {
    errors.push('ไม่พบส่วนข้อมูล stores ในไฟล์สำรอง');
  }

  if (errors.length > 0 || !isPlainObject(parsed.stores) || !exportedAt || databaseVersion === null) {
    return {
      valid: false,
      errors,
      warnings,
      prepared: null,
    };
  }

  const rawStores = parsed.stores;

  // Verify checksum if provided
  if (typeof parsed.checksum === 'string' && parsed.checksum.startsWith('fnv1a:')) {
    const recomputed = computeChecksum(JSON.stringify(rawStores));
    if (recomputed !== parsed.checksum) {
      return {
        valid: false,
        errors: [
          'ตรวจสอบความสมบูรณ์ของไฟล์ไม่ผ่าน (Checksum ไม่ตรงกัน) ไฟล์อาจถูกแก้ไขหรือดาวน์โหลดไม่ครบ',
        ],
        warnings,
        prepared: null,
      };
    }
  } else {
    warnings.push('ไม่พบค่า Checksum ในไฟล์สำรอง');
  }

  // Check required core stores
  for (const requiredStore of REQUIRED_CORE_STORES) {
    if (!Array.isArray(rawStores[requiredStore])) {
      errors.push(`ไม่พบตารางข้อมูลหลัก "${requiredStore}" ในไฟล์สำรอง`);
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      prepared: null,
    };
  }

  // Validate and prepare every store record
  const preparedStores = {} as Record<StoreName, unknown[]>;
  let attachmentsBytes = 0;

  for (const storeName of ALL_STORE_NAMES) {
    const rawList = rawStores[storeName];

    if (rawList === undefined) {
      preparedStores[storeName] = [];
      warnings.push(
        `ไฟล์สำรองไม่มีตาราง "${storeName}" (อาจมาจากเวอร์ชันเก่ากว่า) จะตั้งเป็นรายการว่าง`,
      );
      continue;
    }

    if (!Array.isArray(rawList)) {
      errors.push(`รูปแบบข้อมูลในตาราง "${storeName}" ไม่ถูกต้อง`);
      continue;
    }

    const schemaDef = STORE_SCHEMA[storeName];
    const keyPath = schemaDef.keyPath;

    if (storeName === 'attachments') {
      const decodedAttachments: AttachmentRecord[] = [];

      for (let i = 0; i < rawList.length; i += 1) {
        const item = rawList[i];
        if (!isPlainObject(item)) {
          errors.push(`ไฟล์แนบลำดับที่ ${i + 1} มีโครงสร้างไม่ถูกต้อง`);
          break;
        }

        const ownerType = item.ownerType as AttachmentOwnerType;
        const ownerId = item.ownerId;
        const fileName = item.fileName;
        const mimeType = item.mimeType;
        const dataBase64 = item.dataBase64;
        const createdAt = item.createdAt;

        if (
          !VALID_ATTACHMENT_OWNERS.includes(ownerType) ||
          typeof ownerId !== 'number' ||
          !Number.isSafeInteger(ownerId) ||
          ownerId <= 0 ||
          typeof fileName !== 'string' ||
          !fileName.trim() ||
          typeof mimeType !== 'string' ||
          !mimeType.trim() ||
          typeof dataBase64 !== 'string' ||
          !dataBase64.trim()
        ) {
          errors.push(
            `ข้อมูลไฟล์แนบลำดับที่ ${i + 1} ไม่ครบถ้วนหรือไม่ถูกต้อง`,
          );
          break;
        }

        if (
          item.id !== undefined &&
          (typeof item.id !== 'number' ||
            !Number.isSafeInteger(item.id) ||
            item.id <= 0)
        ) {
          errors.push(`รหัสไฟล์แนบลำดับที่ ${i + 1} ไม่ถูกต้อง`);
          break;
        }

        try {
          const bytes = base64ToUint8Array(dataBase64);
          if (bytes.byteLength <= 0) {
            errors.push(`ไฟล์แนบ "${fileName}" ไม่มีข้อมูล`);
            break;
          }

          const safeMimeType = sanitizeAttachmentMimeType(
            mimeType,
            warnings,
            fileName.trim(),
          );

          const blob = new Blob([bytes.buffer as ArrayBuffer], {
            type: safeMimeType,
          });
          attachmentsBytes += blob.size;

          const record: AttachmentRecord = {
            ...(item.id !== undefined ? { id: item.id as number } : {}),
            ownerType,
            ownerId,
            fileName: fileName.trim(),
            mimeType: safeMimeType,
            size: blob.size,
            blob,
            createdAt:
              typeof createdAt === 'string' && createdAt.trim()
                ? createdAt
                : exportedAt,
          };

          decodedAttachments.push(record);
        } catch {
          errors.push(
            `ไม่สามารถถอดรหัสไฟล์แนบ "${fileName}" ได้ (Base64 เสียหาย)`,
          );
          break;
        }
      }

      preparedStores.attachments = decodedAttachments;
      continue;
    }

    const validatedList: Record<string, unknown>[] = [];
    const monetaryRules = MONETARY_STORE_RULES[storeName];

    for (let i = 0; i < rawList.length; i += 1) {
      const item = rawList[i];
      if (!isPlainObject(item)) {
        errors.push(`ข้อมูลใน "${storeName}" ลำดับที่ ${i + 1} ไม่ถูกต้อง`);
        break;
      }

      if (keyPath === 'key') {
        if (typeof item.key !== 'string' || !item.key.trim()) {
          errors.push(`คีย์ใน "${storeName}" ลำดับที่ ${i + 1} ไม่ถูกต้อง`);
          break;
        }
      } else if (item[keyPath] !== undefined) {
        const keyVal = item[keyPath];
        if (
          typeof keyVal !== 'number' ||
          !Number.isSafeInteger(keyVal) ||
          keyVal <= 0
        ) {
          errors.push(`รหัสอ้างอิงใน "${storeName}" ลำดับที่ ${i + 1} ไม่ถูกต้อง`);
          break;
        }
      }

      if (monetaryRules) {
        let monetaryError = false;
        for (const rule of monetaryRules) {
          if (!isValidSatangValue(item[rule.field], rule.rule)) {
            errors.push(
              `จำนวนเงิน (${rule.field}) ใน "${storeName}" ลำดับที่ ${i + 1} ไม่ใช่จำนวนเต็มสตางค์ที่ถูกต้อง`,
            );
            monetaryError = true;
            break;
          }
        }
        if (monetaryError) break;
      }

      validatedList.push(sanitizeJsonValue(item));
    }

    preparedStores[storeName] = validatedList;
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      prepared: null,
    };
  }

  return {
    valid: true,
    errors: [],
    warnings,
    prepared: {
      exportedAt,
      databaseVersion,
      stores: preparedStores,
      summary: buildSummaryCounts(preparedStores, attachmentsBytes),
    },
  };
}

/**
 * Atomically restore all stores inside ONE single IndexedDB readwrite transaction.
 * If any error occurs mid-restore (e.g., storage quota exceeded), IndexedDB
 * automatically aborts and rolls back all changes so existing data is never lost.
 */
export async function restoreFromPreparedBackup(
  prepared: PreparedBackupRestore,
): Promise<void> {
  const restoredAt = new Date().toISOString();

  await runDatabaseTransaction<boolean>(
    ALL_STORE_NAMES,
    'readwrite',
    (transaction, setResult) => {
      for (const storeName of ALL_STORE_NAMES) {
        const store = transaction.objectStore(storeName);
        store.clear();

        const records = prepared.stores[storeName] ?? [];
        for (const record of records) {
          store.put(record);
        }
      }

      const appMetaStore = transaction.objectStore('appMeta');
      appMetaStore.put({
        key: 'lastRestoredAt',
        value: restoredAt,
        updatedAt: restoredAt,
      } satisfies AppMetaRecord);

      setResult(true);
    },
  );
}
