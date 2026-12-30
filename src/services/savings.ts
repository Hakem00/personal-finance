import {
  getAllSavingsGoals,
  getSavingsGoalById,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} from '../db/repositories/savings-goals';

import {
  getSavingsContributions,
  getSavingsContributionById,
  createSavingsContribution,
  updateSavingsContribution,
  deleteSavingsContribution,
} from '../db/repositories/savings-contributions';

import {
  hasLinkedTransaction,
  removeLinkedTransactions,
  removeLinkedTransactionsByIds,
  upsertLinkedTransaction,
} from './transaction-links';

import type {
  SavingsGoalRecord,
  SavingsContributionRecord,
} from '../db/schema';

export type SavingsGoal = SavingsGoalRecord;
export type SavingsContribution = SavingsContributionRecord;

export interface SavingsSyncOptions {
  syncToTransactions?: boolean;
}

export interface SavingsSummary {
  savingsGoalId: number;
  targetAmount: number;
  totalSaved: number;
  remainingAmount: number;
  progressPercentage: number;
  contributionCount: number;
}

export interface SavingsGoalWithSummary extends SavingsGoal {
  summary: SavingsSummary;
}

async function syncSavingsContributionTx(
  contribution: SavingsContribution,
): Promise<void> {
  if (contribution.id == null) return;
  const goal = await getSavingsGoalById(contribution.savingsGoalId);
  if (!goal) return;

  await upsertLinkedTransaction({
    sourceType: 'savings_contribution',
    sourceId: contribution.id,
    sourceRoute: `/saving/${contribution.savingsGoalId}`,
    type: 'expense',
    categoryName: 'เงินออม',
    amount: contribution.amount,
    description: `ฝากเงินออม: ${goal.name}`,
    note: contribution.note,
    occurredAt: contribution.contributedAt,
  });
}

/**
 * Savings goal CRUD
 */
export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  return getAllSavingsGoals();
}

export async function getSavingsGoal(
  id: number,
): Promise<SavingsGoal | null> {
  return (await getSavingsGoalById(id)) ?? null;
}

export async function addSavingsGoal(
  input: Parameters<typeof createSavingsGoal>[0],
) {
  return createSavingsGoal(input);
}

export async function editSavingsGoal(
  id: number,
  input: Parameters<typeof updateSavingsGoal>[1],
) {
  const existing = await getSavingsGoalById(id);
  const ok = await updateSavingsGoal(id, input);

  if (ok && existing && input.name && input.name.trim() !== existing.name) {
    const contributions = await getSavingsContributions(id);
    for (const c of contributions) {
      if (
        c.id != null &&
        (await hasLinkedTransaction('savings_contribution', c.id))
      ) {
        await syncSavingsContributionTx(c);
      }
    }
  }

  return ok;
}

export async function removeSavingsGoal(id: number) {
  const contributions = await getSavingsContributions(id);
  const contribIds = contributions
    .map((c) => c.id)
    .filter((cid): cid is number => cid != null);

  const ok = await deleteSavingsGoal(id);
  if (ok) {
    await removeLinkedTransactionsByIds('savings_contribution', contribIds);
  }
  return ok;
}

/**
 * Savings contribution CRUD
 */
export async function getSavingsContributionHistory(
  savingsGoalId: number,
): Promise<SavingsContribution[]> {
  return getSavingsContributions(savingsGoalId);
}

export async function addSavingsContribution(
  input: Parameters<typeof createSavingsContribution>[0],
  options?: SavingsSyncOptions,
) {
  const createdId = await createSavingsContribution(input);

  if (options?.syncToTransactions !== false) {
    const created = await getSavingsContributionById(createdId);
    if (created) {
      await syncSavingsContributionTx(created);
    }
  }

  return createdId;
}

export async function editSavingsContribution(
  id: number,
  input: Parameters<typeof updateSavingsContribution>[1],
  options?: SavingsSyncOptions,
) {
  const ok = await updateSavingsContribution(id, input);

  if (ok) {
    if (options?.syncToTransactions === false) {
      await removeLinkedTransactions('savings_contribution', id);
    } else if (
      options?.syncToTransactions === true ||
      (await hasLinkedTransaction('savings_contribution', id))
    ) {
      const updated = await getSavingsContributionById(id);
      if (updated) {
        await syncSavingsContributionTx(updated);
      }
    }
  }

  return ok;
}

export async function removeSavingsContribution(id: number) {
  const ok = await deleteSavingsContribution(id);
  if (ok) {
    await removeLinkedTransactions('savings_contribution', id);
  }
  return ok;
}

/**
 * Calculate savings summary.
 *
 * totalSaved = sum of all contributions
 * remainingAmount = max(targetAmount - totalSaved, 0)
 * progressPercentage = min(totalSaved / targetAmount * 100, 100)
 *
 * All monetary values are in satang.
 */
export async function getSavingsSummary(
  savingsGoalId: number,
): Promise<SavingsSummary> {
  const goal = await getSavingsGoalById(savingsGoalId);

  if (!goal) {
    throw new Error('ไม่พบเป้าหมายเงินออม');
  }

  const contributions = await getSavingsContributions(savingsGoalId);

  const totalSaved = contributions.reduce(
    (total, contribution) => total + contribution.amount,
    0,
  );

  const remainingAmount = Math.max(goal.targetAmount - totalSaved, 0);

  const progressPercentage =
    goal.targetAmount > 0
      ? Math.min((totalSaved / goal.targetAmount) * 100, 100)
      : 0;

  return {
    savingsGoalId,
    targetAmount: goal.targetAmount,
    totalSaved,
    remainingAmount,
    progressPercentage,
    contributionCount: contributions.length,
  };
}

/**
 * Get all savings goals with calculated summaries.
 */
export async function getSavingsGoalsWithSummary(): Promise<
  SavingsGoalWithSummary[]
> {
  const goals = await getAllSavingsGoals();

  return Promise.all(
    goals.map(async (goal) => {
      const summary = await getSavingsSummary(goal.id!);

      return {
        ...goal,
        summary,
      };
    }),
  );
}

/**
 * Calculate total savings across all goals.
 */
export async function getTotalSavings(): Promise<number> {
  const goals = await getSavingsGoalsWithSummary();

  return goals.reduce((total, goal) => total + goal.summary.totalSaved, 0);
}
