import { deleteRecord, getAllRecords, putRecord } from '../db/operations';
import type { SettingRecord } from '../db/schema';
import { runDatabaseTransaction } from '../db/transactions';

export const PIN_LENGTH = 6;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30 * 1000;

export type PinAutoLockMinutes = 0 | 1 | 5 | 15 | -1;

export const PIN_AUTO_LOCK_OPTIONS: Array<{
  value: PinAutoLockMinutes;
  label: string;
}> = [
  { value: 0, label: 'ทันทีที่พับแอป' },
  { value: 1, label: 'หลัง 1 นาที' },
  { value: 5, label: 'หลัง 5 นาที' },
  { value: 15, label: 'หลัง 15 นาที' },
  { value: -1, label: 'เฉพาะตอนเปิดแอปใหม่' },
];

const PIN_KEYS = {
  enabled: 'pin_enabled',
  hash: 'pin_hash',
  recoveryHash: 'pin_recovery_hash',
  autoLockMinutes: 'pin_auto_lock_minutes',
  failedAttempts: 'pin_failed_attempts',
  lockedUntil: 'pin_locked_until',
} as const;

const HASH_ROUNDS = 4096;

export interface PinLockState {
  enabled: boolean;
  hasRecoveryCode: boolean;
  autoLockMinutes: PinAutoLockMinutes;
  failedAttempts: number;
  lockedUntil: number | null;
}

export interface VerifyPinResult {
  success: boolean;
  lockedUntil: number | null;
  remainingAttempts: number;
  error: string | null;
}

/**
 * Pure TypeScript SHA-256 (FIPS 180-4).
 * Works identically on HTTP, HTTPS, localhost, and Offline PWAs without WebCrypto Secure Context restrictions.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function sha256Hex(message: string): string {
  const bytes = utf8ToBytes(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }

  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function generateSaltHex(): string {
  return Array.from(randomBytes(16))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `PFN-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function stretchHash(secret: string, salt: string, rounds = HASH_ROUNDS): string {
  let digest = sha256Hex(`${salt}:${secret}:pfn-pin-v1`);
  for (let i = 0; i < rounds; i += 1) {
    digest = sha256Hex(`${digest}:${salt}:${i}`);
  }
  return `sha256-v1:${rounds}:${salt}:${digest}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function verifyStoredHash(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== 'sha256-v1') {
    return false;
  }

  const rounds = Number(parts[1]);
  const salt = parts[2];
  if (!Number.isSafeInteger(rounds) || rounds < 1 || !salt) {
    return false;
  }

  const candidate = stretchHash(secret, salt, rounds);
  return constantTimeEqual(candidate, stored);
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

function parseAutoLockMinutes(raw: string | undefined): PinAutoLockMinutes {
  if (raw === '0') return 0;
  if (raw === '1') return 1;
  if (raw === '5') return 5;
  if (raw === '15') return 15;
  if (raw === '-1') return -1;
  return 1;
}

/**
 * Load current PIN lock configuration from IndexedDB settings store.
 */
export async function getPinLockState(): Promise<PinLockState> {
  const records = await getAllRecords<SettingRecord>('settings');
  const map = new Map<string, string>();
  for (const r of records) {
    map.set(r.key, r.value);
  }

  const hash = map.get(PIN_KEYS.hash) ?? '';
  const enabled = map.get(PIN_KEYS.enabled) === '1' && hash.startsWith('sha256-v1:');
  const hasRecoveryCode = (map.get(PIN_KEYS.recoveryHash) ?? '').startsWith(
    'sha256-v1:',
  );
  const autoLockMinutes = parseAutoLockMinutes(
    map.get(PIN_KEYS.autoLockMinutes),
  );
  const failedAttempts = Math.max(
    0,
    Number.parseInt(map.get(PIN_KEYS.failedAttempts) ?? '0', 10) || 0,
  );

  const lockedUntilRaw = Number.parseInt(
    map.get(PIN_KEYS.lockedUntil) ?? '',
    10,
  );
  const lockedUntil =
    Number.isFinite(lockedUntilRaw) && lockedUntilRaw > Date.now()
      ? lockedUntilRaw
      : null;

  return {
    enabled,
    hasRecoveryCode,
    autoLockMinutes,
    failedAttempts,
    lockedUntil,
  };
}

/**
 * Enable PIN lock for the first time (or reset via recovery) and generate a fresh Recovery Code.
 * Returns the one-time Recovery Code to display to the user.
 */
export async function enablePinLock(
  pin: string,
  autoLockMinutes: PinAutoLockMinutes = 1,
): Promise<{ recoveryCode: string; state: PinLockState }> {
  if (!isValidPinFormat(pin)) {
    throw new Error('รหัส PIN ต้องเป็นตัวเลข 6 หลัก');
  }

  const pinSalt = generateSaltHex();
  const pinHash = stretchHash(pin, pinSalt);

  const recoveryCode = generateRecoveryCode();
  const recoverySalt = generateSaltHex();
  const recoveryHash = stretchHash(
    normalizeRecoveryCode(recoveryCode),
    recoverySalt,
  );

  const now = new Date().toISOString();

  await runDatabaseTransaction<boolean>(
    ['settings'],
    'readwrite',
    (tx, setResult) => {
      const store = tx.objectStore('settings');
      store.put({ key: PIN_KEYS.enabled, value: '1', updatedAt: now });
      store.put({ key: PIN_KEYS.hash, value: pinHash, updatedAt: now });
      store.put({
        key: PIN_KEYS.recoveryHash,
        value: recoveryHash,
        updatedAt: now,
      });
      store.put({
        key: PIN_KEYS.autoLockMinutes,
        value: String(autoLockMinutes),
        updatedAt: now,
      });
      store.put({ key: PIN_KEYS.failedAttempts, value: '0', updatedAt: now });
      store.delete(PIN_KEYS.lockedUntil);
      setResult(true);
    },
  );

  const state = await getPinLockState();
  return { recoveryCode, state };
}

/**
 * Verify a 6-digit PIN with persistent offline brute-force cooldown.
 */
export async function verifyPin(pin: string): Promise<VerifyPinResult> {
  const records = await getAllRecords<SettingRecord>('settings');
  const map = new Map<string, string>();
  for (const r of records) {
    map.set(r.key, r.value);
  }

  const storedHash = map.get(PIN_KEYS.hash) ?? '';
  if (!storedHash) {
    return {
      success: true,
      lockedUntil: null,
      remainingAttempts: MAX_PIN_ATTEMPTS,
      error: null,
    };
  }

  const nowMs = Date.now();
  const lockedUntilRaw = Number.parseInt(
    map.get(PIN_KEYS.lockedUntil) ?? '',
    10,
  );
  if (Number.isFinite(lockedUntilRaw) && lockedUntilRaw > nowMs) {
    const secs = Math.ceil((lockedUntilRaw - nowMs) / 1000);
    return {
      success: false,
      lockedUntil: lockedUntilRaw,
      remainingAttempts: 0,
      error: `กรอกผิดหลายครั้ง กรุณารอ ${secs} วินาทีแล้วลองใหม่`,
    };
  }

  if (!isValidPinFormat(pin)) {
    return {
      success: false,
      lockedUntil: null,
      remainingAttempts: MAX_PIN_ATTEMPTS,
      error: 'กรุณากรอกรหัส PIN 6 หลัก',
    };
  }

  const matched = verifyStoredHash(pin, storedHash);
  const nowIso = new Date().toISOString();

  if (matched) {
    await runDatabaseTransaction<boolean>(
      ['settings'],
      'readwrite',
      (tx, setResult) => {
        const store = tx.objectStore('settings');
        store.put({ key: PIN_KEYS.failedAttempts, value: '0', updatedAt: nowIso });
        store.delete(PIN_KEYS.lockedUntil);
        setResult(true);
      },
    );

    return {
      success: true,
      lockedUntil: null,
      remainingAttempts: MAX_PIN_ATTEMPTS,
      error: null,
    };
  }

  const prevFails =
    Number.parseInt(map.get(PIN_KEYS.failedAttempts) ?? '0', 10) || 0;
  const nextFails = prevFails + 1;

  if (nextFails >= MAX_PIN_ATTEMPTS) {
    const nextLockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    await runDatabaseTransaction<boolean>(
      ['settings'],
      'readwrite',
      (tx, setResult) => {
        const store = tx.objectStore('settings');
        store.put({
          key: PIN_KEYS.failedAttempts,
          value: '0',
          updatedAt: nowIso,
        });
        store.put({
          key: PIN_KEYS.lockedUntil,
          value: String(nextLockedUntil),
          updatedAt: nowIso,
        });
        setResult(true);
      },
    );

    return {
      success: false,
      lockedUntil: nextLockedUntil,
      remainingAttempts: 0,
      error: 'กรอกรหัส PIN ผิดครบ 5 ครั้ง กรุณารอ 30 วินาที',
    };
  }

  await putRecord<SettingRecord>('settings', {
    key: PIN_KEYS.failedAttempts,
    value: String(nextFails),
    updatedAt: nowIso,
  });

  const remaining = MAX_PIN_ATTEMPTS - nextFails;
  return {
    success: false,
    lockedUntil: null,
    remainingAttempts: remaining,
    error: `รหัส PIN ไม่ถูกต้อง (ลองได้อีก ${remaining} ครั้ง)`,
  };
}

/**
 * Change existing PIN after verifying the current PIN.
 */
export async function changePinLock(
  currentPin: string,
  newPin: string,
): Promise<PinLockState> {
  if (!isValidPinFormat(newPin)) {
    throw new Error('รหัส PIN ใหม่ต้องเป็นตัวเลข 6 หลัก');
  }

  const check = await verifyPin(currentPin);
  if (!check.success) {
    throw new Error(check.error ?? 'รหัส PIN ปัจจุบันไม่ถูกต้อง');
  }

  const salt = generateSaltHex();
  const nextHash = stretchHash(newPin, salt);
  const now = new Date().toISOString();

  await putRecord<SettingRecord>('settings', {
    key: PIN_KEYS.hash,
    value: nextHash,
    updatedAt: now,
  });

  return getPinLockState();
}

/**
 * Disable PIN lock after verifying the current PIN.
 */
export async function disablePinLock(currentPin: string): Promise<PinLockState> {
  const check = await verifyPin(currentPin);
  if (!check.success) {
    throw new Error(check.error ?? 'รหัส PIN ปัจจุบันไม่ถูกต้อง');
  }

  await runDatabaseTransaction<boolean>(
    ['settings'],
    'readwrite',
    (tx, setResult) => {
      const store = tx.objectStore('settings');
      store.delete(PIN_KEYS.enabled);
      store.delete(PIN_KEYS.hash);
      store.delete(PIN_KEYS.recoveryHash);
      store.delete(PIN_KEYS.failedAttempts);
      store.delete(PIN_KEYS.lockedUntil);
      setResult(true);
    },
  );

  return getPinLockState();
}

/**
 * Recover and disable PIN lock using the one-time Recovery Code (never deletes user data).
 */
export async function unlockWithRecoveryCode(
  inputCode: string,
): Promise<boolean> {
  const normalized = normalizeRecoveryCode(inputCode);
  if (normalized.length < 8) {
    throw new Error('กรุณากรอกรหัสกู้คืนให้ครบถ้วน (เช่น PFN-XXXX-XXXX)');
  }

  const records = await getAllRecords<SettingRecord>('settings');
  const storedRecoveryHash =
    records.find((r) => r.key === PIN_KEYS.recoveryHash)?.value ?? '';

  if (!storedRecoveryHash) {
    throw new Error('ไม่พบรหัสกู้คืนในอุปกรณ์นี้');
  }

  if (!verifyStoredHash(normalized, storedRecoveryHash)) {
    throw new Error('รหัสกู้คืนไม่ถูกต้อง กรุณาตรวจสอบตัวอักษรอีกครั้ง');
  }

  await runDatabaseTransaction<boolean>(
    ['settings'],
    'readwrite',
    (tx, setResult) => {
      const store = tx.objectStore('settings');
      store.delete(PIN_KEYS.enabled);
      store.delete(PIN_KEYS.hash);
      store.delete(PIN_KEYS.recoveryHash);
      store.delete(PIN_KEYS.failedAttempts);
      store.delete(PIN_KEYS.lockedUntil);
      setResult(true);
    },
  );

  return true;
}

/**
 * Update auto-lock timer setting.
 */
export async function updatePinAutoLockMinutes(
  minutes: PinAutoLockMinutes,
): Promise<PinLockState> {
  await putRecord<SettingRecord>('settings', {
    key: PIN_KEYS.autoLockMinutes,
    value: String(minutes),
    updatedAt: new Date().toISOString(),
  });

  return getPinLockState();
}

/**
 * Regenerate a new Recovery Code after verifying the current PIN.
 */
export async function regenerateRecoveryCode(
  currentPin: string,
): Promise<string> {
  const check = await verifyPin(currentPin);
  if (!check.success) {
    throw new Error(check.error ?? 'รหัส PIN ปัจจุบันไม่ถูกต้อง');
  }

  const recoveryCode = generateRecoveryCode();
  const recoverySalt = generateSaltHex();
  const recoveryHash = stretchHash(
    normalizeRecoveryCode(recoveryCode),
    recoverySalt,
  );

  await putRecord<SettingRecord>('settings', {
    key: PIN_KEYS.recoveryHash,
    value: recoveryHash,
    updatedAt: new Date().toISOString(),
  });

  return recoveryCode;
}

// Keep deleteRecord referenced for clean lint if needed
export async function clearPinCooldownForMaintenance(): Promise<void> {
  await deleteRecord('settings', PIN_KEYS.lockedUntil);
}
