
import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import type {
  InvestmentBusinessRoundRecord,
  InvestmentRecord,
} from "../schema";

export type InvestmentBusinessRound = InvestmentBusinessRoundRecord;

export interface CreateInvestmentBusinessRoundInput {
  investmentId: number;
  roundName?: string | null;
  occurredAt: string;
  costAmount: number;
  revenueAmount: number;
  otherExpenses?: number;
  note?: string | null;
}

export interface UpdateInvestmentBusinessRoundInput {
  investmentId?: number;
  roundName?: string | null;
  occurredAt?: string;
  costAmount?: number;
  revenueAmount?: number;
  otherExpenses?: number;
  note?: string | null;
}

function validateId(id: number, fieldName: string): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateAmount(
  amount: number,
  fieldName: string,
): void {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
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

async function validateBusinessInvestment(
  investmentId: number,
): Promise<InvestmentRecord> {
  validateId(investmentId, "investmentId");

  const investment = await getRecord<InvestmentRecord>(
    "investments",
    investmentId,
  );

  if (!investment) {
    throw new Error("Investment not found.");
  }

  if (investment.type !== "business") {
    throw new Error(
      "Business rounds can only be added to business investments.",
    );
  }

  return investment;
}

function sortRounds(
  rounds: InvestmentBusinessRoundRecord[],
): InvestmentBusinessRoundRecord[] {
  return rounds.sort((a, b) => {
    const dateComparison =
      new Date(b.occurredAt).getTime() -
      new Date(a.occurredAt).getTime();

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all business rounds.
 * Optionally filter by investment ID.
 */
export async function getAllInvestmentBusinessRounds(
  investmentId?: number,
): Promise<InvestmentBusinessRoundRecord[]> {
  if (investmentId !== undefined) {
    validateId(investmentId, "investmentId");
  }

  const rounds =
    await getAllRecords<InvestmentBusinessRoundRecord>(
      "investmentBusinessRounds",
    );

  const filtered =
    investmentId === undefined
      ? rounds
      : rounds.filter(
          (round) => round.investmentId === investmentId,
        );

  return sortRounds(filtered);
}

/**
 * Get business rounds belonging to one investment.
 */
export async function getInvestmentBusinessRounds(
  investmentId: number,
): Promise<InvestmentBusinessRoundRecord[]> {
  validateId(investmentId, "investmentId");

  return getAllInvestmentBusinessRounds(investmentId);
}

/**
 * Get one business round by ID.
 */
export async function getInvestmentBusinessRoundById(
  id: number,
): Promise<InvestmentBusinessRoundRecord | undefined> {
  validateId(id, "id");

  return getRecord<InvestmentBusinessRoundRecord>(
    "investmentBusinessRounds",
    id,
  );
}

/**
 * Create a business round.
 */
export async function createInvestmentBusinessRound(
  input: CreateInvestmentBusinessRoundInput,
): Promise<number> {
  await validateBusinessInvestment(input.investmentId);

  validateDate(input.occurredAt);
  validateAmount(input.costAmount, "costAmount");
  validateAmount(input.revenueAmount, "revenueAmount");

  const otherExpenses = input.otherExpenses ?? 0;
  validateAmount(otherExpenses, "otherExpenses");

  const now = new Date().toISOString();

  const record: Omit<InvestmentBusinessRoundRecord, "id"> = {
    investmentId: input.investmentId,
    roundName: input.roundName?.trim() || null,
    occurredAt: input.occurredAt,
    costAmount: input.costAmount,
    revenueAmount: input.revenueAmount,
    otherExpenses,
    note: input.note?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord(
    "investmentBusinessRounds",
    record,
  );

  return Number(id);
}

/**
 * Update an existing business round.
 */
export async function updateInvestmentBusinessRound(
  id: number,
  input: UpdateInvestmentBusinessRoundInput,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<InvestmentBusinessRoundRecord>(
      "investmentBusinessRounds",
      id,
    );

  if (!existing) {
    return false;
  }

  const investmentId =
    input.investmentId ?? existing.investmentId;

  await validateBusinessInvestment(investmentId);

  const occurredAt = input.occurredAt ?? existing.occurredAt;
  const costAmount = input.costAmount ?? existing.costAmount;
  const revenueAmount =
    input.revenueAmount ?? existing.revenueAmount;
  const otherExpenses =
    input.otherExpenses ?? existing.otherExpenses;

  validateDate(occurredAt);
  validateAmount(costAmount, "costAmount");
  validateAmount(revenueAmount, "revenueAmount");
  validateAmount(otherExpenses, "otherExpenses");

  const updatedRecord: InvestmentBusinessRoundRecord = {
    ...existing,
    investmentId,
    roundName:
      input.roundName === undefined
        ? existing.roundName
        : input.roundName?.trim() || null,
    occurredAt,
    costAmount,
    revenueAmount,
    otherExpenses,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord(
    "investmentBusinessRounds",
    updatedRecord,
  );

  return true;
}

/**
 * Delete one business round.
 */
export async function deleteInvestmentBusinessRound(
  id: number,
): Promise<boolean> {
  validateId(id, "id");

  const existing =
    await getRecord<InvestmentBusinessRoundRecord>(
      "investmentBusinessRounds",
      id,
    );

  if (!existing) {
    return false;
  }

  await deleteRecord("investmentBusinessRounds", id);

  return true;
}
