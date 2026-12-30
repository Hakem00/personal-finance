import {
  createCategory,
  getCategoriesByType,
  type TransactionType,
} from '../db/repositories/categories';
import {
  createTransaction,
  deleteTransaction,
  getAllTransactions,
  updateTransaction,
} from '../db/repositories/transactions';
import type {
  TransactionSourceSubKey,
  TransactionSourceType,
} from '../db/schema';

export interface UpsertLinkedTransactionInput {
  sourceType: TransactionSourceType;
  sourceId: number;
  sourceSubKey?: TransactionSourceSubKey | null;
  sourceRoute?: string | null;
  type: TransactionType;
  categoryName: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  amount: number;
  description: string;
  note?: string | null;
  occurredAt: string;
}

const CATEGORY_META: Record<string, { icon: string; color: string }> = {
  หนี้สิน: { icon: '◧', color: '#F43F5E' },
  ให้ยืมเงิน: { icon: '⇄', color: '#E8CC6F' },
  การลงทุน: { icon: '◉', color: '#93C5FD' },
  เงินออม: { icon: '◇', color: '#C4B5FD' },
  กองทุนฉุกเฉิน: { icon: '◌', color: '#34D399' },
};

/**
 * Find or create a category for linked financial module transactions.
 */
export async function ensureLinkedCategory(
  type: TransactionType,
  name: string,
  icon?: string | null,
  color?: string | null,
): Promise<number | null> {
  const normalized = name.trim();
  if (!normalized) return null;

  const existingList = await getCategoriesByType(type);
  const found = existingList.find(
    (cat) => cat.name.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase(),
  );

  if (found?.id != null) {
    return found.id;
  }

  const preset = CATEGORY_META[normalized];

  try {
    const created = await createCategory({
      name: normalized,
      type,
      icon: icon ?? preset?.icon ?? null,
      color: color ?? preset?.color ?? null,
    });
    return created.id ?? null;
  } catch {
    // Handle concurrent creation race cleanly by re-querying
    const retryList = await getCategoriesByType(type);
    const retryFound = retryList.find(
      (cat) =>
        cat.name.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase(),
    );
    return retryFound?.id ?? null;
  }
}

/**
 * Create or update the 1-to-1 linked transaction for a financial module event.
 * Guarantees no duplicate records when editing the source record.
 */
export async function upsertLinkedTransaction(
  input: UpsertLinkedTransactionInput,
): Promise<void> {
  if (!Number.isSafeInteger(input.sourceId) || input.sourceId <= 0) return;
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    await removeLinkedTransactions(
      input.sourceType,
      input.sourceId,
      input.sourceSubKey ?? undefined,
    );
    return;
  }

  const subKey = input.sourceSubKey ?? null;
  const categoryId = await ensureLinkedCategory(
    input.type,
    input.categoryName,
    input.categoryIcon,
    input.categoryColor,
  );

  const allTransactions = await getAllTransactions();
  const matching = allTransactions.filter(
    (tx) =>
      tx.sourceType === input.sourceType &&
      tx.sourceId === input.sourceId &&
      (tx.sourceSubKey ?? null) === subKey,
  );

  const primary = matching[0];

  // Clean up any accidental extra duplicates if present
  if (matching.length > 1) {
    for (const extra of matching.slice(1)) {
      if (extra.id != null) {
        await deleteTransaction(extra.id);
      }
    }
  }

  if (primary?.id != null) {
    await updateTransaction(primary.id, {
      type: input.type,
      categoryId,
      descriptionId: null,
      description: input.description,
      amount: input.amount,
      note: input.note ?? null,
      occurredAt: input.occurredAt,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      sourceSubKey: subKey,
      sourceRoute: input.sourceRoute ?? primary.sourceRoute ?? null,
    });
    return;
  }

  await createTransaction({
    type: input.type,
    categoryId,
    descriptionId: null,
    description: input.description,
    amount: input.amount,
    note: input.note ?? null,
    occurredAt: input.occurredAt,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    sourceSubKey: subKey,
    sourceRoute: input.sourceRoute ?? null,
  });
}

/**
 * Remove linked transactions matching a source record (optionally scoped to a subKey).
 */
export async function removeLinkedTransactions(
  sourceType: TransactionSourceType,
  sourceId: number,
  sourceSubKey?: TransactionSourceSubKey,
): Promise<void> {
  if (!Number.isSafeInteger(sourceId) || sourceId <= 0) return;

  const allTransactions = await getAllTransactions();
  const targets = allTransactions.filter(
    (tx) =>
      tx.sourceType === sourceType &&
      tx.sourceId === sourceId &&
      (sourceSubKey === undefined || (tx.sourceSubKey ?? null) === sourceSubKey),
  );

  for (const tx of targets) {
    if (tx.id != null) {
      await deleteTransaction(tx.id);
    }
  }
}

/**
 * Remove linked transactions for a batch of source record IDs (used on parent cascade delete).
 */
export async function removeLinkedTransactionsByIds(
  sourceType: TransactionSourceType,
  sourceIds: number[],
): Promise<void> {
  const idSet = new Set(
    sourceIds.filter((id) => Number.isSafeInteger(id) && id > 0),
  );
  if (idSet.size === 0) return;

  const allTransactions = await getAllTransactions();
  const targets = allTransactions.filter(
    (tx) =>
      tx.sourceType === sourceType &&
      tx.sourceId != null &&
      idSet.has(tx.sourceId),
  );

  for (const tx of targets) {
    if (tx.id != null) {
      await deleteTransaction(tx.id);
    }
  }
}

/**
 * Check whether a source record currently has at least one linked transaction.
 */
export async function hasLinkedTransaction(
  sourceType: TransactionSourceType,
  sourceId: number,
): Promise<boolean> {
  if (!Number.isSafeInteger(sourceId) || sourceId <= 0) return false;

  const allTransactions = await getAllTransactions();
  return allTransactions.some(
    (tx) => tx.sourceType === sourceType && tx.sourceId === sourceId,
  );
}

export interface LinkedBadgeInfo {
  label: string;
  color: string;
}

export function getLinkedTransactionBadgeInfo(
  sourceType: TransactionSourceType | null | undefined,
): LinkedBadgeInfo | null {
  switch (sourceType) {
    case 'liability_payment':
      return { label: '🔗 หนี้สิน / ให้ยืม', color: '#F59E0B' };
    case 'lending_principal':
      return { label: '🔗 ให้ยืมเงิน', color: '#E8CC6F' };
    case 'investment_contribution':
      return { label: '🔗 การลงทุน', color: '#93C5FD' };
    case 'investment_business_round':
      return { label: '🔗 ธุรกิจ', color: '#34D399' };
    case 'savings_contribution':
      return { label: '🔗 เงินออม', color: '#C4B5FD' };
    case 'emergency_fund':
      return { label: '🔗 กองทุนฉุกเฉิน', color: '#34D399' };
    default:
      return null;
  }
}
