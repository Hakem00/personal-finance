
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  AttachmentRecord,
  InvestmentRecord,
  InvestmentContributionRecord,
  InvestmentBusinessRoundRecord,
  InvestmentType,
} from '../schema';

export type Investment = InvestmentRecord;

export interface CreateInvestmentInput {
  name: string;
  type: InvestmentType;
  counterparty?: string | null;
  collateral?: string | null;
  interestRate?: number | null;
  interestMethod?: string | null;
  dueAt?: string | null;
  details?: string | null;
  note?: string | null;
}

export type UpdateInvestmentInput = Partial<CreateInvestmentInput>;

const VALID_TYPES: InvestmentType[] = [
  'stocks',
  'lending',
  'pawn',
  'business',
  'real_estate',
  'other',
];

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสการลงทุนไม่ถูกต้อง');
  }
}

function normalizeName(name: string): string {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('กรุณาระบุชื่อการลงทุน');
  }

  return name.trim();
}

function validateType(type: InvestmentType): void {
  if (!VALID_TYPES.includes(type)) {
    throw new Error('ประเภทการลงทุนไม่ถูกต้อง');
  }
}

function validateInterestRate(
  interestRate: number | null | undefined
): void {
  if (
    interestRate !== undefined &&
    interestRate !== null &&
    (!Number.isFinite(interestRate) || interestRate < 0)
  ) {
    throw new Error('อัตราดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ศูนย์ขึ้นไป');
  }
}

function validateDueAt(dueAt: string | null | undefined): void {
  if (
    dueAt !== undefined &&
    dueAt !== null &&
    dueAt.trim() !== '' &&
    Number.isNaN(Date.parse(dueAt))
  ) {
    throw new Error('วันที่ครบกำหนดไม่ถูกต้อง');
  }
}

export async function getAllInvestments(): Promise<Investment[]> {
  const records =
    await getAllRecords<InvestmentRecord>('investments');

  return records.sort((a, b) =>
    a.name.localeCompare(b.name, 'th')
  );
}

export async function getInvestmentsByType(
  type: InvestmentType
): Promise<Investment[]> {
  validateType(type);

  const records =
    await getAllRecords<InvestmentRecord>('investments');

  return records
    .filter((investment) => investment.type === type)
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export async function getInvestmentById(
  id: number
): Promise<Investment | null> {
  validateId(id);

  const record = await getRecord<InvestmentRecord>(
    'investments',
    id
  );

  return record ?? null;
}

export async function createInvestment(
  input: CreateInvestmentInput
): Promise<Investment> {
  const name = normalizeName(input.name);
  validateType(input.type);
  validateInterestRate(input.interestRate);
  validateDueAt(input.dueAt);

  const now = new Date().toISOString();

  const record: InvestmentRecord = {
    name,
    type: input.type,
    counterparty: input.counterparty ?? null,
    collateral: input.collateral ?? null,
    interestRate: input.interestRate ?? null,
    interestMethod: input.interestMethod ?? null,
    dueAt: input.dueAt ?? null,
    details: input.details ?? null,
    note: input.note ?? null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('investments', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateInvestment(
  id: number,
  input: UpdateInvestmentInput
): Promise<Investment> {
  validateId(id);

  const existing = await getInvestmentById(id);

  if (!existing) {
    throw new Error('ไม่พบข้อมูลการลงทุนที่ต้องการแก้ไข');
  }

  const name =
    input.name === undefined
      ? existing.name
      : normalizeName(input.name);

  const type = input.type ?? existing.type;

  validateType(type);

  const interestRate =
    input.interestRate === undefined
      ? existing.interestRate
      : input.interestRate;

  const dueAt =
    input.dueAt === undefined
      ? existing.dueAt
      : input.dueAt;

  validateInterestRate(interestRate);
  validateDueAt(dueAt);

  const updated: InvestmentRecord = {
    ...existing,
    name,
    type,
    counterparty:
      input.counterparty === undefined
        ? existing.counterparty
        : input.counterparty,
    collateral:
      input.collateral === undefined
        ? existing.collateral
        : input.collateral,
    interestRate,
    interestMethod:
      input.interestMethod === undefined
        ? existing.interestMethod
        : input.interestMethod,
    dueAt,
    details:
      input.details === undefined
        ? existing.details
        : input.details,
    note:
      input.note === undefined
        ? existing.note
        : input.note,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('investments', updated);

  return updated;
}

export async function deleteInvestment(id: number): Promise<void> {
  validateId(id);

  const existing = await getInvestmentById(id);

  if (!existing) {
    throw new Error('ไม่พบข้อมูลการลงทุนที่ต้องการลบ');
  }

  await runDatabaseTransaction(
    [
      'investments',
      'investmentContributions',
      'investmentBusinessRounds',
      'attachments',
    ],
    'readwrite',
    (transaction, setResult) => {
      const investmentStore = transaction.objectStore('investments');
      const contributionStore = transaction.objectStore(
        'investmentContributions'
      );
      const roundStore = transaction.objectStore(
        'investmentBusinessRounds'
      );
      const attachmentStore = transaction.objectStore('attachments');

      let investmentFound = false;
      let contributions: InvestmentContributionRecord[] = [];
      let rounds: InvestmentBusinessRoundRecord[] = [];
      let attachments: AttachmentRecord[] = [];

      let pending = 4;

      const finishRequest = () => {
        pending -= 1;

        if (pending !== 0) {
          return;
        }

        if (!investmentFound) {
          transaction.abort();
          return;
        }

        for (const contribution of contributions) {
          if (contribution.id !== undefined) {
            contributionStore.delete(contribution.id);
          }
        }

        for (const round of rounds) {
          if (round.id !== undefined) {
            roundStore.delete(round.id);
          }
        }

        for (const attachment of attachments) {
          if (
            attachment.ownerType === 'investment' &&
            attachment.ownerId === id &&
            attachment.id !== undefined
          ) {
            attachmentStore.delete(attachment.id);
          }
        }

        investmentStore.delete(id);
        setResult(undefined);
      };

      const investmentRequest = investmentStore.get(id);

      investmentRequest.onsuccess = () => {
        investmentFound = Boolean(investmentRequest.result);
        finishRequest();
      };

      const contributionRequest = contributionStore.getAll();

      contributionRequest.onsuccess = () => {
        contributions = (
          contributionRequest.result as InvestmentContributionRecord[]
        ).filter((item) => item.investmentId === id);

        finishRequest();
      };

      const roundRequest = roundStore.getAll();

      roundRequest.onsuccess = () => {
        rounds = (
          roundRequest.result as InvestmentBusinessRoundRecord[]
        ).filter((item) => item.investmentId === id);

        finishRequest();
      };

      const attachmentRequest = attachmentStore.getAll();

      attachmentRequest.onsuccess = () => {
        attachments = attachmentRequest.result as AttachmentRecord[];
        finishRequest();
      };
    }
  );
}
