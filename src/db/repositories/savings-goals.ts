
import {
  addRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import { runDatabaseTransaction } from "../transactions";

import type {
  SavingsGoalRecord,
  SavingsContributionRecord,
} from "../schema";

export interface CreateSavingsGoalInput {
  name: string;
  targetAmount: number;
  note?: string | null;
}

export interface UpdateSavingsGoalInput {
  name?: string;
  targetAmount?: number;
  note?: string | null;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("ID must be a positive safe integer.");
  }
}

function validateName(name: string): string {
  const normalized = name.trim();

  if (!normalized) {
    throw new Error("Savings goal name is required.");
  }

  return normalized;
}

function validateTargetAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(
      "Target amount must be a positive safe integer.",
    );
  }
}

function sortGoals(
  goals: SavingsGoalRecord[],
): SavingsGoalRecord[] {
  return goals.sort((a, b) => {
    const dateComparison =
      b.updatedAt.localeCompare(a.updatedAt);

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all savings goals.
 */
export async function getAllSavingsGoals(): Promise<
  SavingsGoalRecord[]
> {
  const goals = await getAllRecords<SavingsGoalRecord>(
    "savingsGoals",
  );

  return sortGoals(goals);
}

/**
 * Get one savings goal by ID.
 */
export async function getSavingsGoalById(
  id: number,
): Promise<SavingsGoalRecord | undefined> {
  validateId(id);

  return getRecord<SavingsGoalRecord>("savingsGoals", id);
}

/**
 * Create a savings goal.
 */
export async function createSavingsGoal(
  input: CreateSavingsGoalInput,
): Promise<number> {
  const name = validateName(input.name);

  validateTargetAmount(input.targetAmount);

  const now = new Date().toISOString();

  const record: Omit<SavingsGoalRecord, "id"> = {
    name,
    targetAmount: input.targetAmount,
    note: input.note?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord("savingsGoals", record);

  return Number(id);
}

/**
 * Update an existing savings goal.
 */
export async function updateSavingsGoal(
  id: number,
  input: UpdateSavingsGoalInput,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<SavingsGoalRecord>(
    "savingsGoals",
    id,
  );

  if (!existing) {
    return false;
  }

  const name =
    input.name === undefined
      ? existing.name
      : validateName(input.name);

  const targetAmount =
    input.targetAmount ?? existing.targetAmount;

  validateTargetAmount(targetAmount);

  const updatedRecord: SavingsGoalRecord = {
    ...existing,
    name,
    targetAmount,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("savingsGoals", updatedRecord);

  return true;
}

/**
 * Delete a savings goal and its contributions.
 * Both stores are updated in one database transaction.
 */
export async function deleteSavingsGoal(
  id: number,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<SavingsGoalRecord>(
    "savingsGoals",
    id,
  );

  if (!existing) {
    return false;
  }

  const contributions =
    await getAllRecords<SavingsContributionRecord>(
      "savingsContributions",
    );

  const relatedContributions = contributions.filter(
    (item) => item.savingsGoalId === id,
  );

  return runDatabaseTransaction<boolean>(
    ["savingsGoals", "savingsContributions"],
    "readwrite",
    (transaction, setResult) => {
      const goalsStore = transaction.objectStore("savingsGoals");
      const contributionsStore = transaction.objectStore(
        "savingsContributions",
      );

      for (const contribution of relatedContributions) {
        if (contribution.id !== undefined) {
          contributionsStore.delete(contribution.id);
        }
      }

      goalsStore.delete(id);

      setResult(true);
    },
  );
}
