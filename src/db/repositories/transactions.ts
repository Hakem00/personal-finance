
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  TransactionRecord,
  TransactionSourceSubKey,
  TransactionSourceType,
  CategoryRecord,
  TransactionDescriptionRecord,
  AttachmentRecord,
} from '../schema';

export type Transaction = TransactionRecord;
export type TransactionType = 'income' | 'expense';

export interface CreateTransactionInput {
  type: TransactionType;
  categoryId?: number | null;
  descriptionId?: number | null;
  description?: string | null;
  amount: number;
  note?: string | null;
  imageUri?: string | null;
  imageAttachmentId?: number | null;
  sourceType?: TransactionSourceType | null;
  sourceId?: number | null;
  sourceSubKey?: TransactionSourceSubKey | null;
  sourceRoute?: string | null;
  occurredAt: string;
}

export type UpdateTransactionInput = Partial<CreateTransactionInput>;

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสรายการไม่ถูกต้อง');
  }
}

function validateType(type: TransactionType): void {
  if (type !== 'income' && type !== 'expense') {
    throw new Error('ประเภทรายการไม่ถูกต้อง');
  }
}

function validateAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('จำนวนเงินต้องเป็นจำนวนเต็มบวกในหน่วยสตางค์');
  }
}

function validateDate(date: string): void {
  if (
    typeof date !== 'string' ||
    !date.trim() ||
    Number.isNaN(Date.parse(date))
  ) {
    throw new Error('วันที่รายการไม่ถูกต้อง');
  }
}

async function validateReferences(
  type: TransactionType,
  categoryId: number | null,
  descriptionId: number | null
): Promise<void> {
  if (categoryId !== null) {
    validateId(categoryId);

    const category = await getRecord<CategoryRecord>(
      'categories',
      categoryId
    );

    if (!category) {
      throw new Error('ไม่พบหมวดหมู่ที่เลือก');
    }

    if (category.type !== type) {
      throw new Error('หมวดหมู่ไม่ตรงกับประเภทรายการ');
    }
  }

  if (descriptionId !== null) {
    validateId(descriptionId);

    const description =
      await getRecord<TransactionDescriptionRecord>(
        'transactionDescriptions',
        descriptionId
      );

    if (!description) {
      throw new Error('ไม่พบคำอธิบายที่เลือก');
    }

    if (description.type !== type) {
      throw new Error('คำอธิบายไม่ตรงกับประเภทรายการ');
    }
  }
}

export async function getAllTransactions(): Promise<Transaction[]> {
  const records = await getAllRecords<TransactionRecord>('transactions');

  return records.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() -
      new Date(a.occurredAt).getTime()
  );
}

export async function getTransactionsByType(
  type: TransactionType
): Promise<Transaction[]> {
  validateType(type);

  const records = await getAllRecords<TransactionRecord>('transactions');

  return records
    .filter((record) => record.type === type)
    .sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() -
        new Date(a.occurredAt).getTime()
    );
}

export async function getTransactionById(
  id: number
): Promise<Transaction | null> {
  validateId(id);

  const record = await getRecord<TransactionRecord>('transactions', id);

  return record ?? null;
}

export async function createTransaction(
  input: CreateTransactionInput
): Promise<Transaction> {
  validateType(input.type);
  validateAmount(input.amount);
  validateDate(input.occurredAt);

  const categoryId = input.categoryId ?? null;
  const descriptionId = input.descriptionId ?? null;

  await validateReferences(
    input.type,
    categoryId,
    descriptionId
  );

  const now = new Date().toISOString();

  const record: TransactionRecord = {
    type: input.type,
    categoryId,
    descriptionId,
    description: input.description?.trim() || null,
    amount: input.amount,
    note: input.note?.trim() || null,
    imageUri: input.imageUri ?? null,
    imageAttachmentId: input.imageAttachmentId ?? null,
    sourceType: input.sourceType ?? null,
    sourceId: input.sourceId ?? null,
    sourceSubKey: input.sourceSubKey ?? null,
    sourceRoute: input.sourceRoute ?? null,
    occurredAt: input.occurredAt,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('transactions', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateTransaction(
  id: number,
  input: UpdateTransactionInput
): Promise<Transaction> {
  validateId(id);

  const existing = await getTransactionById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการที่ต้องการแก้ไข');
  }

  const type = input.type ?? existing.type;
  const amount = input.amount ?? existing.amount;
  const occurredAt = input.occurredAt ?? existing.occurredAt;

  validateType(type);
  validateAmount(amount);
  validateDate(occurredAt);

  const categoryId =
    input.categoryId === undefined
      ? existing.categoryId
      : input.categoryId;

  const descriptionId =
    input.descriptionId === undefined
      ? existing.descriptionId
      : input.descriptionId;

  await validateReferences(type, categoryId, descriptionId);

  const updated: TransactionRecord = {
    ...existing,
    type,
    amount,
    occurredAt,
    categoryId,
    descriptionId,
    description:
      input.description === undefined
        ? existing.description
        : input.description?.trim() || null,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    imageUri:
      input.imageUri === undefined
        ? existing.imageUri
        : input.imageUri,
    imageAttachmentId:
      input.imageAttachmentId === undefined
        ? existing.imageAttachmentId ?? null
        : input.imageAttachmentId,
    sourceType:
      input.sourceType === undefined
        ? existing.sourceType ?? null
        : input.sourceType,
    sourceId:
      input.sourceId === undefined
        ? existing.sourceId ?? null
        : input.sourceId,
    sourceSubKey:
      input.sourceSubKey === undefined
        ? existing.sourceSubKey ?? null
        : input.sourceSubKey,
    sourceRoute:
      input.sourceRoute === undefined
        ? existing.sourceRoute ?? null
        : input.sourceRoute,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('transactions', updated);

  return updated;
}

export async function deleteTransaction(id: number): Promise<void> {
  validateId(id);

  const existing = await getTransactionById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการที่ต้องการลบ');
  }

  await runDatabaseTransaction(
    ['transactions', 'attachments'],
    'readwrite',
    (transaction, setResult) => {
      const transactionStore = transaction.objectStore('transactions');
      const attachmentStore = transaction.objectStore('attachments');

      let record: TransactionRecord | undefined;
      let attachments: AttachmentRecord[] = [];
      let pending = 2;

      const finishRequest = () => {
        pending -= 1;

        if (pending !== 0) {
          return;
        }

        if (!record) {
          transaction.abort();
          return;
        }

        for (const attachment of attachments) {
          if (attachment.id === undefined) continue;

          const ownedByTransaction =
            attachment.ownerType === 'transaction' &&
            attachment.ownerId === id;
          const referencedByTransaction =
            record.imageAttachmentId != null &&
            attachment.id === record.imageAttachmentId;

          if (ownedByTransaction || referencedByTransaction) {
            attachmentStore.delete(attachment.id);
          }
        }

        transactionStore.delete(id);
        setResult(undefined);
      };

      const recordRequest = transactionStore.get(id);
      recordRequest.onsuccess = () => {
        record = recordRequest.result as TransactionRecord | undefined;
        finishRequest();
      };

      const attachmentRequest = attachmentStore.getAll();
      attachmentRequest.onsuccess = () => {
        attachments = attachmentRequest.result as AttachmentRecord[];
        finishRequest();
      };
    }
  );
}
