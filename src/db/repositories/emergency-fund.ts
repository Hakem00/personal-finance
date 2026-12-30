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
  name?: string;
  targetAmount: number;
}

export interface UpdateEmergencyFundInput {
  name?: string;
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

function normalizeFundName(name?: string): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed || "กองทุนฉุกเฉินหลัก";
}

/**
 * Get all emergency fund topics.
 */
export async function getAllEmergencyFunds(): Promise<
  EmergencyFundRecord[]
> {
  const funds = await getAllRecords<EmergencyFundRecord>(
    "emergencyFund",
  );

  return funds.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
}

/**
 * Get the first emergency fund (retained for compatibility).
 */
export async function getEmergencyFund(): Promise<
  EmergencyFundRecord | undefined
> {
  const funds = await getAllEmergencyFunds();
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
 * Create an emergency fund topic (supports multiple topics).
 */
export async function createEmergencyFund(
  input: CreateEmergencyFundInput,
): Promise<number> {
  validateTargetAmount(input.targetAmount);

  const now = new Date().toISOString();

  const record: Omit<EmergencyFundRecord, "id"> = {
    name: normalizeFundName(input.name),
    targetAmount: input.targetAmount,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord("emergencyFund", record);

  return Number(id);
}

/**
 * Update an emergency fund topic name and/or target.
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

  const name =
    input.name === undefined
      ? existing.name ?? "กองทุนฉุกเฉินหลัก"
      : normalizeFundName(input.name);

  const updatedRecord: EmergencyFundRecord = {
    ...existing,
    name,
    targetAmount,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("emergencyFund", updatedRecord);

  return true;
}

/**
 * Delete an emergency fund topic and its transactions.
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
