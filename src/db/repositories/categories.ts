
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
  deleteRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  CategoryRecord,
  TransactionRecord,
} from '../schema';

export type TransactionType = 'income' | 'expense';

export type Category = CategoryRecord;

export interface CreateCategoryInput {
  name: string;
  type: TransactionType;
  icon?: string | null;
  color?: string | null;
}

export interface UpdateCategoryInput {
  name?: string;
  icon?: string | null;
  color?: string | null;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสหมวดหมู่ไม่ถูกต้อง');
  }
}

function normalizeName(name: string): string {
  if (typeof name !== 'string') {
    throw new Error('กรุณาระบุชื่อหมวดหมู่');
  }

  const normalized = name.trim();

  if (!normalized) {
    throw new Error('กรุณาระบุชื่อหมวดหมู่');
  }

  if (normalized.length > 100) {
    throw new Error('ชื่อหมวดหมู่ต้องไม่เกิน 100 ตัวอักษร');
  }

  return normalized;
}

function validateType(type: TransactionType): void {
  if (type !== 'income' && type !== 'expense') {
    throw new Error('ประเภทรายการไม่ถูกต้อง');
  }
}

function ensureEditable(category: CategoryRecord): void {
  if (category.isSystem === 1) {
    throw new Error('ไม่สามารถแก้ไขหรือลบหมวดหมู่ระบบได้');
  }
}

async function ensureUniqueName(
  name: string,
  type: TransactionType,
  excludeId?: number
): Promise<void> {
  const categories = await getAllRecords<CategoryRecord>('categories');

  const duplicate = categories.some(
    (category) =>
      category.type === type &&
      category.name.trim().toLocaleLowerCase() ===
        name.toLocaleLowerCase() &&
      category.id !== excludeId
  );

  if (duplicate) {
    throw new Error('มีชื่อหมวดหมู่นี้ในประเภทเดียวกันแล้ว');
  }
}

export async function getAllCategories(): Promise<Category[]> {
  const categories = await getAllRecords<CategoryRecord>('categories');

  return categories.sort((a, b) =>
    a.name.localeCompare(b.name, 'th')
  );
}

export async function getCategoriesByType(
  type: TransactionType
): Promise<Category[]> {
  validateType(type);

  const categories = await getAllRecords<CategoryRecord>('categories');

  return categories
    .filter((category) => category.type === type)
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export async function getCategoryById(
  id: number
): Promise<Category | null> {
  validateId(id);

  const category = await getRecord<CategoryRecord>('categories', id);

  return category ?? null;
}

export async function createCategory(
  input: CreateCategoryInput
): Promise<Category> {
  const name = normalizeName(input.name);
  validateType(input.type);

  await ensureUniqueName(name, input.type);

  const now = new Date().toISOString();

  const record: CategoryRecord = {
    name,
    type: input.type,
    icon: input.icon ?? null,
    color: input.color ?? null,
    isSystem: 0,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('categories', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateCategory(
  id: number,
  input: UpdateCategoryInput
): Promise<Category> {
  validateId(id);

  const existing = await getCategoryById(id);

  if (!existing) {
    throw new Error('ไม่พบหมวดหมู่ที่ต้องการแก้ไข');
  }

  ensureEditable(existing);

  const name =
    input.name === undefined
      ? existing.name
      : normalizeName(input.name);

  await ensureUniqueName(name, existing.type, id);

  const updated: CategoryRecord = {
    ...existing,
    name,
    icon:
      input.icon === undefined
        ? existing.icon
        : input.icon,
    color:
      input.color === undefined
        ? existing.color
        : input.color,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('categories', updated);

  return updated;
}

export async function deleteCategory(id: number): Promise<void> {
  validateId(id);

  await runDatabaseTransaction(
    ['categories', 'transactions'],
    'readwrite',
    (transaction, setResult) => {
      const categoryStore = transaction.objectStore('categories');
      const transactionStore = transaction.objectStore('transactions');

      const categoryRequest = categoryStore.get(id);

      categoryRequest.onsuccess = () => {
        const category = categoryRequest.result as
          | CategoryRecord
          | undefined;

        if (!category) {
          transaction.abort();
          return;
        }

        try {
          ensureEditable(category);
        } catch {
          transaction.abort();
          return;
        }

        const recordsRequest = transactionStore.getAll();

        recordsRequest.onsuccess = () => {
          const records = recordsRequest.result as TransactionRecord[];

          for (const record of records) {
            if (record.categoryId === id) {
              transactionStore.put({
                ...record,
                categoryId: null,
                updatedAt: new Date().toISOString(),
              });
            }
          }

          categoryStore.delete(id);
          setResult(undefined);
        };
      };
    }
  );
}
