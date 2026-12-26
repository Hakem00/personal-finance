
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
  deleteRecord,
} from '../operations';

import type {
  InvestmentRecord,
  InvestmentContributionRecord,
} from '../schema';

export type InvestmentContribution = InvestmentContributionRecord;

export interface CreateInvestmentContributionInput {
  investmentId: number;
  amount: number;
  saleAmount?: number | null;
  otherExpenses?: number;
  note?: string | null;
  investedAt: string;
}

export interface UpdateInvestmentContributionInput {
  amount?: number;
  saleAmount?: number | null;
  otherExpenses?: number;
  note?: string | null;
  investedAt?: string;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสข้อมูลไม่ถูกต้อง');
  }
}

function validatePositiveAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('จำนวนเงินต้องเป็นจำนวนเต็มบวกในหน่วยสตางค์');
  }
}

function validateNonNegativeAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('จำนวนเงินต้องเป็นจำนวนเต็มตั้งแต่ศูนย์ขึ้นไป');
  }
}

function validateDate(date: string): void {
  if (
    typeof date !== 'string' ||
    !date.trim() ||
    Number.isNaN(Date.parse(date))
  ) {
    throw new Error('วันที่ลงทุนไม่ถูกต้อง');
  }
}

async function validateInvestment(investmentId: number): Promise<void> {
  validateId(investmentId);

  const investment = await getRecord<InvestmentRecord>(
    'investments',
    investmentId
  );

  if (!investment) {
    throw new Error('ไม่พบข้อมูลการลงทุน');
  }

  if (investment.type === 'business') {
    throw new Error(
      'การลงทุนประเภทธุรกิจต้องบันทึกผ่านรายการรอบธุรกิจ'
    );
  }
}

export async function getAllInvestmentContributions(): Promise<
  InvestmentContribution[]
> {
  const records =
    await getAllRecords<InvestmentContributionRecord>(
      'investmentContributions'
    );

  return records.sort(
    (a, b) =>
      new Date(b.investedAt).getTime() -
      new Date(a.investedAt).getTime()
  );
}

export async function getInvestmentContributions(
  investmentId: number
): Promise<InvestmentContribution[]> {
  validateId(investmentId);

  const records =
    await getAllRecords<InvestmentContributionRecord>(
      'investmentContributions'
    );

  return records
    .filter((record) => record.investmentId === investmentId)
    .sort(
      (a, b) =>
        new Date(b.investedAt).getTime() -
        new Date(a.investedAt).getTime()
    );
}

export async function getInvestmentContributionById(
  id: number
): Promise<InvestmentContribution | null> {
  validateId(id);

  const record = await getRecord<InvestmentContributionRecord>(
    'investmentContributions',
    id
  );

  return record ?? null;
}

export async function createInvestmentContribution(
  input: CreateInvestmentContributionInput
): Promise<InvestmentContribution> {
  await validateInvestment(input.investmentId);

  validatePositiveAmount(input.amount);
  validateDate(input.investedAt);

  const saleAmount = input.saleAmount ?? null;
  const otherExpenses = input.otherExpenses ?? 0;

  if (saleAmount !== null) {
    validatePositiveAmount(saleAmount);
  }

  validateNonNegativeAmount(otherExpenses);

  const now = new Date().toISOString();

  const record: InvestmentContributionRecord = {
    investmentId: input.investmentId,
    amount: input.amount,
    saleAmount,
    otherExpenses,
    note: input.note?.trim() || null,
    investedAt: input.investedAt,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('investmentContributions', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateInvestmentContribution(
  id: number,
  input: UpdateInvestmentContributionInput
): Promise<InvestmentContribution> {
  validateId(id);

  const existing = await getInvestmentContributionById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการลงทุนที่ต้องการแก้ไข');
  }

  const amount = input.amount ?? existing.amount;

  const saleAmount =
    input.saleAmount === undefined
      ? existing.saleAmount
      : input.saleAmount;

  const otherExpenses =
    input.otherExpenses ?? existing.otherExpenses;

  const investedAt = input.investedAt ?? existing.investedAt;

  validatePositiveAmount(amount);
  validateDate(investedAt);

  if (saleAmount !== null) {
    validatePositiveAmount(saleAmount);
  }

  validateNonNegativeAmount(otherExpenses);

  const updated: InvestmentContributionRecord = {
    ...existing,
    amount,
    saleAmount,
    otherExpenses,
    investedAt,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('investmentContributions', updated);

  return updated;
}

export async function deleteInvestmentContribution(
  id: number
): Promise<void> {
  validateId(id);

  const existing = await getInvestmentContributionById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการลงทุนที่ต้องการลบ');
  }

  await deleteRecord('investmentContributions', id);
}
