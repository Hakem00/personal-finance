import {
  getAllEmergencyFunds,
  getEmergencyFund,
  getEmergencyFundById,
  createEmergencyFund,
  updateEmergencyFund,
  deleteEmergencyFund,
} from '../db/repositories/emergency-fund';

import {
  getAllEmergencyFundTransactions,
  getEmergencyFundTransactions,
  getEmergencyFundTransactionById,
  createEmergencyFundTransaction,
  updateEmergencyFundTransaction,
  deleteEmergencyFundTransaction,
} from '../db/repositories/emergency-fund-transactions';

import {
  hasLinkedTransaction,
  removeLinkedTransactions,
  removeLinkedTransactionsByIds,
  upsertLinkedTransaction,
} from './transaction-links';

import type {
  EmergencyFundRecord,
  EmergencyFundTransactionRecord,
} from '../db/schema';

export type EmergencyFund = EmergencyFundRecord;
export type EmergencyFundTransaction = EmergencyFundTransactionRecord;

export interface EmergencyFundSyncOptions {
  syncToTransactions?: boolean;
}

export interface EmergencyFundSummary {
  targetAmount: number;
  totalDeposits: number;
  totalWithdrawals: number;
  currentBalance: number;
  remainingAmount: number;
  progressPercentage: number;
  transactionCount: number;
}

export interface EmergencyFundWithSummary extends EmergencyFund {
  summary: EmergencyFundSummary;
}

export function getEmergencyFundDisplayName(
  fund: Pick<EmergencyFundRecord, 'name'> | null | undefined,
): string {
  const trimmed = fund?.name?.trim();
  return trimmed || 'กองทุนฉุกเฉินหลัก';
}

async function syncEmergencyFundTx(
  tx: EmergencyFundTransaction,
): Promise<void> {
  if (tx.id == null) return;
  const isDeposit = tx.type === 'deposit';
  const parent = await getEmergencyFundById(tx.emergencyFundId);
  const topicName = parent?.name?.trim();
  const suffix = topicName ? `: ${topicName}` : '';

  await upsertLinkedTransaction({
    sourceType: 'emergency_fund',
    sourceId: tx.id,
    sourceRoute: '/emergency-fund',
    type: isDeposit ? 'expense' : 'income',
    categoryName: 'กองทุนฉุกเฉิน',
    amount: tx.amount,
    description: isDeposit
      ? `ฝากกองทุนฉุกเฉิน${suffix}`
      : `ถอนกองทุนฉุกเฉิน${suffix}`,
    note: tx.note,
    occurredAt: tx.occurredAt,
  });
}

/**
 * Get first emergency fund (compatibility).
 */
export async function getEmergencyFundData(): Promise<EmergencyFund | null> {
  return (await getEmergencyFund()) ?? null;
}

/**
 * Create a new emergency fund topic.
 */
export async function addEmergencyFund(
  input: Parameters<typeof createEmergencyFund>[0],
) {
  return createEmergencyFund(input);
}

/**
 * Update an emergency fund topic name and/or target.
 */
export async function editEmergencyFund(
  id: number,
  input: Parameters<typeof updateEmergencyFund>[1],
) {
  const existing = await getEmergencyFundById(id);
  const ok = await updateEmergencyFund(id, input);

  if (ok && existing && input.name !== undefined) {
    const prevName = existing.name?.trim() ?? '';
    const nextName = input.name.trim();
    if (prevName !== nextName) {
      const txs = await getEmergencyFundTransactions(id);
      for (const tx of txs) {
        if (
          tx.id != null &&
          (await hasLinkedTransaction('emergency_fund', tx.id))
        ) {
          await syncEmergencyFundTx(tx);
        }
      }
    }
  }

  return ok;
}

/**
 * Delete an emergency fund topic and its linked transactions.
 */
export async function removeEmergencyFund(id: number): Promise<boolean> {
  const txs = await getEmergencyFundTransactions(id);
  const txIds = txs
    .map((tx) => tx.id)
    .filter((txId): txId is number => txId != null);

  const ok = await deleteEmergencyFund(id);
  if (ok) {
    await removeLinkedTransactionsByIds('emergency_fund', txIds);
  }
  return ok;
}

/**
 * Get emergency fund transaction history (for a specific topic, or all topics if omitted).
 */
export async function getEmergencyFundHistory(
  emergencyFundId?: number,
): Promise<EmergencyFundTransaction[]> {
  if (emergencyFundId === undefined) {
    return getAllEmergencyFundTransactions();
  }
  return getEmergencyFundTransactions(emergencyFundId);
}

/**
 * Add deposit or withdrawal.
 */
export async function addEmergencyFundTransaction(
  input: Parameters<typeof createEmergencyFundTransaction>[0],
  options?: EmergencyFundSyncOptions,
) {
  const createdId = await createEmergencyFundTransaction(input);

  if (options?.syncToTransactions !== false) {
    const created = await getEmergencyFundTransactionById(createdId);
    if (created) {
      await syncEmergencyFundTx(created);
    }
  }

  return createdId;
}

/**
 * Update deposit or withdrawal.
 */
export async function editEmergencyFundTransaction(
  id: number,
  input: Parameters<typeof updateEmergencyFundTransaction>[1],
  options?: EmergencyFundSyncOptions,
) {
  const ok = await updateEmergencyFundTransaction(id, input);

  if (ok) {
    if (options?.syncToTransactions === false) {
      await removeLinkedTransactions('emergency_fund', id);
    } else if (
      options?.syncToTransactions === true ||
      (await hasLinkedTransaction('emergency_fund', id))
    ) {
      const updated = await getEmergencyFundTransactionById(id);
      if (updated) {
        await syncEmergencyFundTx(updated);
      }
    }
  }

  return ok;
}

/**
 * Delete deposit or withdrawal.
 */
export async function removeEmergencyFundTransaction(id: number) {
  const ok = await deleteEmergencyFundTransaction(id);
  if (ok) {
    await removeLinkedTransactions('emergency_fund', id);
  }
  return ok;
}

/**
 * Calculate summary for a specific emergency fund topic.
 */
export async function getEmergencyFundSummary(
  emergencyFundId: number,
): Promise<EmergencyFundSummary> {
  const fund = await getEmergencyFundById(emergencyFundId);

  if (!fund) {
    throw new Error('ไม่พบข้อมูลเงินสำรองฉุกเฉิน');
  }

  const transactions = await getEmergencyFundTransactions(emergencyFundId);

  let totalDeposits = 0;
  let totalWithdrawals = 0;

  for (const transaction of transactions) {
    if (transaction.type === 'deposit') {
      totalDeposits += transaction.amount;
    } else if (transaction.type === 'withdrawal') {
      totalWithdrawals += transaction.amount;
    }
  }

  const currentBalance = totalDeposits - totalWithdrawals;
  const remainingAmount = Math.max(fund.targetAmount - currentBalance, 0);
  const progressPercentage =
    fund.targetAmount > 0 ? (currentBalance / fund.targetAmount) * 100 : 0;

  return {
    targetAmount: fund.targetAmount,
    totalDeposits,
    totalWithdrawals,
    currentBalance,
    remainingAmount,
    progressPercentage,
    transactionCount: transactions.length,
  };
}

/**
 * Get all emergency fund topics with individual calculated summaries.
 */
export async function getEmergencyFundsWithSummary(): Promise<
  EmergencyFundWithSummary[]
> {
  const funds = await getAllEmergencyFunds();

  return Promise.all(
    funds.map(async (fund) => {
      const summary = await getEmergencyFundSummary(fund.id!);
      return {
        ...fund,
        summary,
      };
    }),
  );
}

/**
 * Combined emergency fund summary across all topics (used by Dashboard).
 */
export async function getEmergencyFundWithSummary(): Promise<
  EmergencyFundWithSummary | null
> {
  const funds = await getEmergencyFundsWithSummary();

  if (funds.length === 0) {
    return null;
  }

  if (funds.length === 1) {
    return funds[0];
  }

  const targetAmount = funds.reduce((sum, f) => sum + f.summary.targetAmount, 0);
  const totalDeposits = funds.reduce(
    (sum, f) => sum + f.summary.totalDeposits,
    0,
  );
  const totalWithdrawals = funds.reduce(
    (sum, f) => sum + f.summary.totalWithdrawals,
    0,
  );
  const currentBalance = totalDeposits - totalWithdrawals;
  const remainingAmount = Math.max(targetAmount - currentBalance, 0);
  const progressPercentage =
    targetAmount > 0 ? (currentBalance / targetAmount) * 100 : 0;
  const transactionCount = funds.reduce(
    (sum, f) => sum + f.summary.transactionCount,
    0,
  );

  return {
    ...funds[0],
    targetAmount,
    summary: {
      targetAmount,
      totalDeposits,
      totalWithdrawals,
      currentBalance,
      remainingAmount,
      progressPercentage,
      transactionCount,
    },
  };
}
