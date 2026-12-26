
import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import type {
  SavingsContributionRecord,
  SavingsGoalRecord,
} from "../schema";

export interface CreateSavingsContributionInput {
  savingsGoalId: number;
  amount: number;
  note?: string | null;
  contributedAt: string;
}

export interface UpdateSavingsContributionInput {
  savingsGoalId?: number;
  amount?: number;
  note?: string | null;
  contributedAt?: string;
}

function validateId(id: number, fieldName: string): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(
      "Contribution amount must be a positive safe integer.",
    );
  }
}

function validateDate(value: string): void {
  if (
    typeof value !== "string" ||
    value.trim() === "" ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new Error("Invalid contributedAt date.");
  }
}

async function validateSavingsGoal(
  savingsGoalId: number,
): Promise<SavingsGoalRecord> {
  validateId(savingsGoalId, "savingsGoalId");

  const goal = await getRecord<SavingsGoalRecord>(
    "savingsGoals",
    savingsGoalId,
  );

  if (!goal) {
    throw new Error("Savings goal not found.");
  }

  return goal;
}

function sortContributions(
  contributions: SavingsContributionRecord[],
): SavingsContributionRecord[] {
  return contributions.sort((a, b) => {
    const dateComparison =
      b.contributedAt.localeCompare(a.contributedAt);

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all savings contributions.
 * Optionally filter by savings goal ID.
 */
export async function getAllSavingsContributions(
  savingsGoalId?: number,
): Promise<SavingsContributionRecord[]> {
  if (savingsGoalId !== undefined) {
    validateId(savingsGoalId, "savingsGoalId");
  }

  const contributions =
    await getAllRecords<SavingsContributionRecord>(
      "savingsContributions",
    );

  const filtered =
    savingsGoalId === undefined
      ? contributions
      : contributions.filter(
          (item) => item.savingsGoalId === savingsGoalId,
        );

  return sortContributions(filtered);
}

/**
 * Get contributions belonging to one savings goal.
 */
export async function getSavingsContributions(
  savingsGoalId: number,
): Promise<SavingsContributionRecord[]> {
  validateId(savingsGoalId, "savingsGoalId");

  return getAllSavingsContributions(savingsGoalId);
}

/**
 * Get one contribution by ID.
 */
export async function getSavingsContributionById(
  id: number,
): Promise<SavingsContributionRecord | undefined> {
  validateId(id, "id");

  return getRecord<SavingsContributionRecord>(
    "savingsContributions",
    id,
  );
}

/**
 * Create a savings contribution.
 */
export async function createSavingsContribution(
  input: CreateSavingsContributionInput,
): Promise<number> {
  await validateSavingsGoal(input.savingsGoalId);

  validateAmount(input.amount);
  validateDate(input.contributedAt);

  const now = new Date().toISOString();

  const record: Omit<SavingsContributionRecord, "id"> = {
    savingsGoalId: input.savingsGoalId,
    amount: input.amount,
    note: input.note?.trim() || null,
    contributedAt: input.contributedAt,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord(
    "savingsContributions",
    record,
  );

  return Number(id);
}

/**
 * Update an existing savings contribution.
 */
export async function updateSavingsContribution(
  id: number,
  input: UpdateSavingsContributionInput,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<SavingsContributionRecord>(
      "savingsContributions",
      id,
    );

  if (!existing) {
    return false;
  }

  const savingsGoalId =
    input.savingsGoalId ?? existing.savingsGoalId;

  if (input.savingsGoalId !== undefined) {
    await validateSavingsGoal(savingsGoalId);
  }

  const amount = input.amount ?? existing.amount;
  const contributedAt =
    input.contributedAt ?? existing.contributedAt;

  validateAmount(amount);
  validateDate(contributedAt);

  const updatedRecord: SavingsContributionRecord = {
    ...existing,
    savingsGoalId,
    amount,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    contributedAt,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("savingsContributions", updatedRecord);

  return true;
}

/**
 * Delete one savings contribution.
 */
export async function deleteSavingsContribution(
  id: number,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<SavingsContributionRecord>(
      "savingsContributions",
      id,
    );

  if (!existing) {
    return false;
  }

  await deleteRecord("savingsContributions", id);

  return true;
}
