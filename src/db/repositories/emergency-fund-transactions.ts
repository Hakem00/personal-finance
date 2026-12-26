
import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import type {
  EmergencyFundRecord,
  EmergencyFundTransactionRecord,
} from "../schema";

export interface CreateEmergencyFundTransactionInput {
  emergencyFundId: number;
  type: "deposit" | "withdrawal";
  amount: number;
  note?: string | null;
  occurredAt: string;
}

export interface UpdateEmergencyFundTransactionInput {
  type?: "deposit" | "withdrawal";
  amount?: number;
  note?: string | null;
  occurredAt?: string;
}

function validateId(id: number, fieldName: string): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(
      "Transaction amount must be a positive safe integer.",
    );
  }
}

function validateType(type: string): void {
  if (type !== "deposit" && type !== "withdrawal") {
    throw new Error("Invalid emergency fund transaction type.");
  }
}

function validateDate(value: string): void {
  if (
    typeof value !== "string" ||
    value.trim() === "" ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new Error("Invalid occurredAt date.");
  }
}

async function validateEmergencyFund(
  emergencyFundId: number,
): Promise<EmergencyFundRecord> {
  validateId(emergencyFundId, "emergencyFundId");

  const fund = await getRecord<EmergencyFundRecord>(
    "emergencyFund",
    emergencyFundId,
  );

  if (!fund) {
    throw new Error("Emergency fund not found.");
  }

  return fund;
}

function calculateBalance(
  transactions: EmergencyFundTransactionRecord[],
): number {
  return transactions.reduce((balance, item) => {
    return item.type === "deposit"
      ? balance + item.amount
      : balance - item.amount;
  }, 0);
}

function sortTransactions(
  transactions: EmergencyFundTransactionRecord[],
): EmergencyFundTransactionRecord[] {
  return transactions.sort((a, b) => {
    const dateComparison =
      b.occurredAt.localeCompare(a.occurredAt);

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all emergency fund transactions.
 * Optionally filter by emergency fund ID.
 */
export async function getAllEmergencyFundTransactions(
  emergencyFundId?: number,
): Promise<EmergencyFundTransactionRecord[]> {
  if (emergencyFundId !== undefined) {
    validateId(emergencyFundId, "emergencyFundId");
  }

  const transactions =
    await getAllRecords<EmergencyFundTransactionRecord>(
      "emergencyFundTransactions",
    );

  const filtered =
    emergencyFundId === undefined
      ? transactions
      : transactions.filter(
          (item) => item.emergencyFundId === emergencyFundId,
        );

  return sortTransactions(filtered);
}

/**
 * Get transactions belonging to one emergency fund.
 */
export async function getEmergencyFundTransactions(
  emergencyFundId: number,
): Promise<EmergencyFundTransactionRecord[]> {
  validateId(emergencyFundId, "emergencyFundId");

  return getAllEmergencyFundTransactions(emergencyFundId);
}

/**
 * Get one emergency fund transaction by ID.
 */
export async function getEmergencyFundTransactionById(
  id: number,
): Promise<EmergencyFundTransactionRecord | undefined> {
  validateId(id, "id");

  return getRecord<EmergencyFundTransactionRecord>(
    "emergencyFundTransactions",
    id,
  );
}

/**
 * Get the current balance of an emergency fund.
 */
export async function getEmergencyFundBalance(
  emergencyFundId: number,
): Promise<number> {
  await validateEmergencyFund(emergencyFundId);

  const transactions =
    await getEmergencyFundTransactions(emergencyFundId);

  return calculateBalance(transactions);
}

/**
 * Create a deposit or withdrawal.
 * A withdrawal cannot exceed the current balance.
 */
export async function createEmergencyFundTransaction(
  input: CreateEmergencyFundTransactionInput,
): Promise<number> {
  await validateEmergencyFund(input.emergencyFundId);

  validateType(input.type);
  validateAmount(input.amount);
  validateDate(input.occurredAt);

  if (input.type === "withdrawal") {
    const balance = await getEmergencyFundBalance(
      input.emergencyFundId,
    );

    if (input.amount > balance) {
      throw new Error(
        "Withdrawal amount exceeds the current emergency fund balance.",
      );
    }
  }

  const now = new Date().toISOString();

  const record: Omit<EmergencyFundTransactionRecord, "id"> = {
    emergencyFundId: input.emergencyFundId,
    type: input.type,
    amount: input.amount,
    note: input.note?.trim() || null,
    occurredAt: input.occurredAt,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord(
    "emergencyFundTransactions",
    record,
  );

  return Number(id);
}

/**
 * Update an existing deposit or withdrawal.
 * When editing a withdrawal, exclude the original transaction
 * from the balance calculation.
 */
export async function updateEmergencyFundTransaction(
  id: number,
  input: UpdateEmergencyFundTransactionInput,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<EmergencyFundTransactionRecord>(
      "emergencyFundTransactions",
      id,
    );

  if (!existing) {
    return false;
  }

  const type = input.type ?? existing.type;
  const amount = input.amount ?? existing.amount;
  const occurredAt =
    input.occurredAt ?? existing.occurredAt;

  validateType(type);
  validateAmount(amount);
  validateDate(occurredAt);

  const transactions =
    await getEmergencyFundTransactions(
      existing.emergencyFundId,
    );

  const balanceWithoutCurrent = calculateBalance(
    transactions.filter((item) => item.id !== id),
  );

  const projectedBalance =
    type === "deposit"
      ? balanceWithoutCurrent + amount
      : balanceWithoutCurrent - amount;

  if (projectedBalance < 0) {
    throw new Error(
      "ไม่สามารถแก้ไขรายการนี้ได้ เนื่องจากจะทำให้ยอดเงินสำรองฉุกเฉินติดลบ",
    );
  }

  const updatedRecord: EmergencyFundTransactionRecord = {
    ...existing,
    type,
    amount,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    occurredAt,
    updatedAt: new Date().toISOString(),
  };

  await putRecord(
    "emergencyFundTransactions",
    updatedRecord,
  );

  return true;
}

/**
 * Delete one emergency fund transaction.
 * Deleting a deposit that would cause a negative balance is blocked.
 */
export async function deleteEmergencyFundTransaction(
  id: number,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<EmergencyFundTransactionRecord>(
      "emergencyFundTransactions",
      id,
    );

  if (!existing) {
    return false;
  }

  if (existing.type === "deposit") {
    const transactions =
      await getEmergencyFundTransactions(
        existing.emergencyFundId,
      );

    const projectedBalance = calculateBalance(
      transactions.filter((item) => item.id !== id),
    );

    if (projectedBalance < 0) {
      throw new Error(
        "ไม่สามารถลบรายการฝากนี้ได้ เนื่องจากมียอดถอนเกินยอดเงินที่เหลืออยู่",
      );
    }
  }

  await deleteRecord("emergencyFundTransactions", id);

  return true;
}
