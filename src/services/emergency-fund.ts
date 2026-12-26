
import {
  getEmergencyFund,
  createEmergencyFund,
  updateEmergencyFund,
} from '../db/repositories/emergency-fund';

import {
  getEmergencyFundTransactions,
  createEmergencyFundTransaction,
  updateEmergencyFundTransaction,
  deleteEmergencyFundTransaction,
} from '../db/repositories/emergency-fund-transactions';

import type {
  EmergencyFundRecord,
  EmergencyFundTransactionRecord,
} from '../db/schema';

export type EmergencyFund = EmergencyFundRecord;
export type EmergencyFundTransaction = EmergencyFundTransactionRecord;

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

/**
 * Get emergency fund.
 */
export async function getEmergencyFundData(): Promise<EmergencyFund | null> {
  return (await getEmergencyFund()) ?? null;
}

/**
 * Create emergency fund.
 */
export async function addEmergencyFund(
  input: Parameters<typeof createEmergencyFund>[0]
) {
  return createEmergencyFund(input);
}

/**
 * Update emergency fund target.
 */
export async function editEmergencyFund(
  id: number,
  input: Parameters<typeof updateEmergencyFund>[1]
) {
  return updateEmergencyFund(id, input);
}

/**
 * Get emergency fund transaction history.
 */
export async function getEmergencyFundHistory(
  emergencyFundId: number
): Promise<EmergencyFundTransaction[]> {
  return getEmergencyFundTransactions(emergencyFundId);
}

/**
 * Add deposit or withdrawal.
 */
export async function addEmergencyFundTransaction(
  input: Parameters<typeof createEmergencyFundTransaction>[0]
) {
  return createEmergencyFundTransaction(input);
}

/**
 * Update deposit or withdrawal.
 */
export async function editEmergencyFundTransaction(
  id: number,
  input: Parameters<typeof updateEmergencyFundTransaction>[1]
) {
  return updateEmergencyFundTransaction(id, input);
}

/**
 * Delete deposit or withdrawal.
 */
export async function removeEmergencyFundTransaction(id: number) {
  return deleteEmergencyFundTransaction(id);
}

/**
 * Calculate emergency fund summary.
 *
 * currentBalance = deposits - withdrawals
 * remainingAmount = max(targetAmount - currentBalance, 0)
 * progressPercentage = currentBalance / targetAmount * 100
 *
 * Progress is intentionally NOT capped at 100%.
 * All monetary values are in satang.
 */
export async function getEmergencyFundSummary(
  emergencyFundId: number
): Promise<EmergencyFundSummary> {
  const fund = await getEmergencyFund();

  if (!fund) {
    throw new Error('ไม่พบข้อมูลเงินสำรองฉุกเฉิน');
  }

  const transactions =
    await getEmergencyFundTransactions(emergencyFundId);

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

  const remainingAmount = Math.max(
    fund.targetAmount - currentBalance,
    0
  );

  const progressPercentage =
    fund.targetAmount > 0
      ? (currentBalance / fund.targetAmount) * 100
      : 0;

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
 * Get emergency fund with calculated summary.
 */
export async function getEmergencyFundWithSummary(): Promise<
  EmergencyFundWithSummary | null
> {
  const fund = await getEmergencyFund();

  if (!fund) {
    return null;
  }

  const summary = await getEmergencyFundSummary(fund.id!);

  return {
    ...fund,
    summary,
  };
}
