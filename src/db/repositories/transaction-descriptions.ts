
import {
  addRecord,
  getAllRecords,
  getRecord,
  putRecord
} from '../operations';

import type {
  TransactionDescriptionRecord,
  TransactionRecord,
} from '../schema';
import { runDatabaseTransaction } from '../transactions';


export type TransactionDescription = TransactionDescriptionRecord;

export type TransactionDescriptionType = 'income' | 'expense';

export interface CreateTransactionDescriptionInput {
  name: string;
  type: TransactionDescriptionType;
}

export interface UpdateTransactionDescriptionInput {
  name: string;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสคำอธิบายไม่ถูกต้อง');
  }
}

function normalizeName(name: string): string {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('กรุณาระบุคำอธิบาย');
  }

  const normalized = name.trim();

  if (normalized.length > 100) {
    throw new Error('คำอธิบายต้องไม่เกิน 100 ตัวอักษร');
  }

  return normalized;
}

function validateType(type: TransactionDescriptionType): void {
  if (type !== 'income' && type !== 'expense') {
    throw new Error('ประเภทธุรกรรมไม่ถูกต้อง');
  }
}

async function ensureUniqueName(
  name: string,
  type: TransactionDescriptionType,
  excludeId?: number
): Promise<void> {
  const records =
    await getAllRecords<TransactionDescriptionRecord>(
      'transactionDescriptions'
    );

  const duplicate = records.some(
    (record) =>
      record.id !== excludeId &&
      record.type === type &&
      record.name.trim().toLocaleLowerCase() ===
        name.trim().toLocaleLowerCase()
  );

  if (duplicate) {
    throw new Error('มีคำอธิบายนี้อยู่แล้วในประเภทธุรกรรมเดียวกัน');
  }
}

export async function getAllTransactionDescriptions(): Promise<
  TransactionDescription[]
> {
  const records =
    await getAllRecords<TransactionDescriptionRecord>(
      'transactionDescriptions'
    );

  return records.sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export async function getTransactionDescriptionsByType(
  type: TransactionDescriptionType
): Promise<TransactionDescription[]> {
  validateType(type);

  const records =
    await getAllRecords<TransactionDescriptionRecord>(
      'transactionDescriptions'
    );

  return records
    .filter((record) => record.type === type)
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export async function getTransactionDescriptionById(
  id: number
): Promise<TransactionDescription | null> {
  validateId(id);

  const record = await getRecord<TransactionDescriptionRecord>(
    'transactionDescriptions',
    id
  );

  return record ?? null;
}

export async function createTransactionDescription(
  input: CreateTransactionDescriptionInput
): Promise<TransactionDescription> {
  const name = normalizeName(input.name);
  validateType(input.type);

  await ensureUniqueName(name, input.type);

  const now = new Date().toISOString();

  const record: TransactionDescriptionRecord = {
    name,
    type: input.type,
    isSystem: 0,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('transactionDescriptions', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateTransactionDescription(
  id: number,
  input: UpdateTransactionDescriptionInput
): Promise<TransactionDescription> {
  validateId(id);

  const existing = await getTransactionDescriptionById(id);

  if (!existing) {
    throw new Error('ไม่พบคำอธิบายที่ต้องการแก้ไข');
  }

  if (existing.isSystem === 1) {
    throw new Error('ไม่สามารถแก้ไขคำอธิบายระบบได้');
  }

  const name = normalizeName(input.name);

  await ensureUniqueName(name, existing.type, id);

  const updated: TransactionDescriptionRecord = {
    ...existing,
    name,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('transactionDescriptions', updated);

  return updated;
}

export async function deleteTransactionDescription(
  id: number
): Promise<boolean> {
  validateId(id);

  const existing = await getTransactionDescriptionById(id);

  if (!existing) {
    return false;
  }

  if (existing.isSystem === 1) {
    throw new Error('ไม่สามารถลบคำอธิบายระบบได้');
  }

  await runDatabaseTransaction(
    ['transactionDescriptions', 'transactions'],
    'readwrite',
    (transaction, setResult) => {
      const descriptionStore = transaction.objectStore(
        'transactionDescriptions'
      );

      const transactionStore = transaction.objectStore('transactions');

      const request = transactionStore.getAll();

      request.onsuccess = () => {
        const records = request.result as TransactionRecord[];
        const now = new Date().toISOString();

        for (const record of records) {
          if (record.descriptionId === id) {
            transactionStore.put({
              ...record,
              descriptionId: null,
              updatedAt: now,
            });
          }
        }

        descriptionStore.delete(id);
        setResult(true);
      };
    }
  );

  return true;
}