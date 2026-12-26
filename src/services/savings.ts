
import {
  getAllSavingsGoals,
  getSavingsGoalById,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} from '../db/repositories/savings-goals';

import {
  getSavingsContributions,
  createSavingsContribution,
  updateSavingsContribution,
  deleteSavingsContribution,
} from '../db/repositories/savings-contributions';

import type {
  SavingsGoalRecord,
  SavingsContributionRecord,
} from '../db/schema';

export type SavingsGoal = SavingsGoalRecord;
export type SavingsContribution = SavingsContributionRecord;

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

/**
 * Savings goal CRUD
 */
export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  return getAllSavingsGoals();
}

export async function getSavingsGoal(
  id: number
): Promise<SavingsGoal | null> {
  return (await getSavingsGoalById(id)) ?? null;
}
export async function addSavingsGoal(
  input: Parameters<typeof createSavingsGoal>[0]
) {
  return createSavingsGoal(input);
}

export async function editSavingsGoal(
  id: number,
  input: Parameters<typeof updateSavingsGoal>[1]
) {
  return updateSavingsGoal(id, input);
}

export async function removeSavingsGoal(id: number) {
  return deleteSavingsGoal(id);
}

/**
 * Savings contribution CRUD
 */
export async function getSavingsContributionHistory(
  savingsGoalId: number
): Promise<SavingsContribution[]> {
  return getSavingsContributions(savingsGoalId);
}

export async function addSavingsContribution(
  input: Parameters<typeof createSavingsContribution>[0]
) {
  return createSavingsContribution(input);
}

export async function editSavingsContribution(
  id: number,
  input: Parameters<typeof updateSavingsContribution>[1]
) {
  return updateSavingsContribution(id, input);
}

export async function removeSavingsContribution(id: number) {
  return deleteSavingsContribution(id);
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
  savingsGoalId: number
): Promise<SavingsSummary> {
  const goal = await getSavingsGoalById(savingsGoalId);

  if (!goal) {
    throw new Error('ไม่พบเป้าหมายเงินออม');
  }

  const contributions =
    await getSavingsContributions(savingsGoalId);

  const totalSaved = contributions.reduce(
    (total, contribution) => total + contribution.amount,
    0
  );

  const remainingAmount = Math.max(
    goal.targetAmount - totalSaved,
    0
  );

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
    })
  );
}

/**
 * Calculate total savings across all goals.
 */
export async function getTotalSavings(): Promise<number> {
  const goals = await getSavingsGoalsWithSummary();

  return goals.reduce(
    (total, goal) => total + goal.summary.totalSaved,
    0
  );
}
