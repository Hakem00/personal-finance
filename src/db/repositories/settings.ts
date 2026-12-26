
import {
  getAllRecords,
  getRecord,
  putRecord,
  deleteRecord,
} from "../operations";

import type { SettingRecord } from "../schema";

export interface SaveSettingInput {
  key: string;
  value: string;
}

function validateKey(key: string): string {
  const normalized = key.trim();

  if (!normalized) {
    throw new Error("Setting key is required.");
  }

  return normalized;
}

/**
 * Get all application settings.
 */
export async function getAllSettings(): Promise<SettingRecord[]> {
  const settings =
    await getAllRecords<SettingRecord>("settings");

  return settings.sort((a, b) =>
    a.key.localeCompare(b.key),
  );
}

/**
 * Get one setting by key.
 */
export async function getSetting(
  key: string,
): Promise<SettingRecord | undefined> {
  const normalizedKey = validateKey(key);

  return getRecord<SettingRecord>("settings", normalizedKey);
}

/**
 * Get a setting value by key.
 */
export async function getSettingValue(
  key: string,
): Promise<string | undefined> {
  const setting = await getSetting(key);

  return setting?.value;
}

/**
 * Save or update one setting.
 * The key is the primary key of the settings store.
 */
export async function saveSetting(
  input: SaveSettingInput,
): Promise<void> {
  const key = validateKey(input.key);

  if (typeof input.value !== "string") {
    throw new Error("Setting value must be a string.");
  }

  const now = new Date().toISOString();

  const record: SettingRecord = {
    key,
    value: input.value,
    updatedAt: now,
  };

  const existing = await getSetting(key);

  if (existing) {
    record.updatedAt = now;
  }

  await putRecord("settings", record);
}

/**
 * Delete one setting by key.
 */
export async function deleteSetting(
  key: string,
): Promise<boolean> {
  const normalizedKey = validateKey(key);

  const existing = await getSetting(normalizedKey);

  if (!existing) {
    return false;
  }

  await deleteRecord("settings", normalizedKey);

  return true;
}
