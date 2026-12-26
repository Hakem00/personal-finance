
import {
  addRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import { runDatabaseTransaction } from "../transactions";

import type {
  EmergencyFundRecord,
  EmergencyFundTransactionRecord,
} from "../schema";

export interface CreateEmergencyFundInput {
  targetAmount: number;
}

export interface UpdateEmergencyFundInput {
  targetAmount?: number;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("ID must be a positive safe integer.");
  }
}

function validateTargetAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(
      "Target amount must be a positive safe integer.",
    );
  }
}

/**
 * Get the single emergency fund.
 */
export async function getEmergencyFund(): Promise<
  EmergencyFundRecord | undefined
> {
  const funds = await getAllRecords<EmergencyFundRecord>(
    "emergencyFund",
  );

  return funds[0];
}

/**
 * Get emergency fund by ID.
 */
export async function getEmergencyFundById(
  id: number,
): Promise<EmergencyFundRecord | undefined> {
  validateId(id);

  return getRecord<EmergencyFundRecord>("emergencyFund", id);
}

/**
 * Create the single emergency fund.
 * Multiple emergency fund records are not allowed.
 */
export async function createEmergencyFund(
  input: CreateEmergencyFundInput,
): Promise<number> {
  validateTargetAmount(input.targetAmount);

  const existing = await getEmergencyFund();

  if (existing) {
    throw new Error(
      "An emergency fund already exists. Update the existing fund instead.",
    );
  }

  const now = new Date().toISOString();

  const record: Omit<EmergencyFundRecord, "id"> = {
    targetAmount: input.targetAmount,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord("emergencyFund", record);

  return Number(id);
}

/**
 * Update the emergency fund target.
 */
export async function updateEmergencyFund(
  id: number,
  input: UpdateEmergencyFundInput,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<EmergencyFundRecord>(
    "emergencyFund",
    id,
  );

  if (!existing) {
    return false;
  }

  const targetAmount =
    input.targetAmount ?? existing.targetAmount;

  validateTargetAmount(targetAmount);

  const updatedRecord: EmergencyFundRecord = {
    ...existing,
    targetAmount,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("emergencyFund", updatedRecord);

  return true;
}

/**
 * Delete the emergency fund and its transactions.
 * Both stores are updated in one database transaction.
 */
export async function deleteEmergencyFund(
  id: number,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<EmergencyFundRecord>(
    "emergencyFund",
    id,
  );

  if (!existing) {
    return false;
  }

  const transactions =
    await getAllRecords<EmergencyFundTransactionRecord>(
      "emergencyFundTransactions",
    );

  const relatedTransactions = transactions.filter(
    (item) => item.emergencyFundId === id,
  );

  return runDatabaseTransaction<boolean>(
    ["emergencyFund", "emergencyFundTransactions"],
    "readwrite",
    (transaction, setResult) => {
      const fundStore = transaction.objectStore("emergencyFund");
      const transactionStore = transaction.objectStore(
        "emergencyFundTransactions",
      );

      for (const item of relatedTransactions) {
        if (item.id !== undefined) {
          transactionStore.delete(item.id);
        }
      }

      fundStore.delete(id);

      setResult(true);
    },
  );
}
