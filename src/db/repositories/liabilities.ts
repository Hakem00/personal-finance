
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  LiabilityDirection,
  LiabilityRecord,
  LiabilityPaymentRecord,
  LiabilityPaymentImageRecord,
  AttachmentRecord,
} from '../schema';

export type Liability = LiabilityRecord;
export type { LiabilityDirection };

export interface LiabilitySummary {
  initialAmount: number;
  totalPaid: number;
  remainingAmount: number;
}

export interface CreateLiabilityInput {
  creditor: string;
  initialAmount: number;
  direction?: LiabilityDirection;
  principalAmount?: number | null;
  interestRate?: number | null;
  note?: string | null;
}

export interface UpdateLiabilityInput {
  creditor?: string;
  initialAmount?: number;
  direction?: LiabilityDirection;
  principalAmount?: number | null;
  interestRate?: number | null;
  note?: string | null;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสหนี้สินไม่ถูกต้อง');
  }
}

function normalizeCreditor(creditor: string): string {
  if (typeof creditor !== 'string' || !creditor.trim()) {
    throw new Error('กรุณาระบุชื่อเจ้าหนี้');
  }

  return creditor.trim();
}

function validateAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('ยอดหนี้ต้องเป็นจำนวนเต็มบวกในหน่วยสตางค์');
  }
}

async function calculateTotalPaid(liabilityId: number): Promise<number> {
  const payments =
    await getAllRecords<LiabilityPaymentRecord>('liabilityPayments');

  return payments
    .filter((payment) => payment.liabilityId === liabilityId)
    .reduce((total, payment) => total + payment.amount, 0);
}

export async function getAllLiabilities(): Promise<Liability[]> {
  const records = await getAllRecords<LiabilityRecord>('liabilities');

  return records.sort((a, b) =>
    a.creditor.localeCompare(b.creditor, 'th')
  );
}

export async function getLiabilityById(
  id: number
): Promise<Liability | null> {
  validateId(id);

  const record = await getRecord<LiabilityRecord>('liabilities', id);

  return record ?? null;
}

export async function getLiabilitySummary(
  id: number
): Promise<LiabilitySummary> {
  const liability = await getLiabilityById(id);

  if (!liability) {
    throw new Error('ไม่พบข้อมูลหนี้สิน');
  }

  const totalPaid = await calculateTotalPaid(id);

  return {
    initialAmount: liability.initialAmount,
    totalPaid,
    remainingAmount: liability.initialAmount - totalPaid,
  };
}

export async function getAllLiabilitySummaries(): Promise<
  Array<Liability & LiabilitySummary>
> {
  const liabilities = await getAllLiabilities();

  const payments =
    await getAllRecords<LiabilityPaymentRecord>('liabilityPayments');

  return liabilities.map((liability) => {
    const totalPaid = payments
      .filter((payment) => payment.liabilityId === liability.id)
      .reduce((total, payment) => total + payment.amount, 0);

    return {
      ...liability,
      initialAmount: liability.initialAmount,
      totalPaid,
      remainingAmount: liability.initialAmount - totalPaid,
    };
  });
}

function normalizeDirection(
  direction?: LiabilityDirection,
): LiabilityDirection {
  if (direction === 'owed_to_me') {
    return 'owed_to_me';
  }
  return 'owed_by_me';
}

function normalizePrincipalAmount(
  direction: LiabilityDirection,
  initialAmount: number,
  principalAmount?: number | null,
): number | null {
  if (direction !== 'owed_to_me') {
    return null;
  }

  if (principalAmount === null || principalAmount === undefined) {
    return initialAmount;
  }

  validateAmount(principalAmount);

  if (initialAmount < principalAmount) {
    throw new Error('ยอดที่ต้องการให้คืนต้องไม่น้อยกว่ายอดเงินต้นที่ให้ยืม');
  }

  return principalAmount;
}

function normalizeInterestRate(
  direction: LiabilityDirection,
  interestRate?: number | null,
): number | null {
  if (direction !== 'owed_to_me') {
    return null;
  }

  if (interestRate === null || interestRate === undefined) {
    return null;
  }

  if (typeof interestRate !== 'number' || !Number.isFinite(interestRate) || interestRate < 0) {
    throw new Error('อัตราดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
  }

  return interestRate;
}

export async function createLiability(
  input: CreateLiabilityInput
): Promise<Liability> {
  const direction = normalizeDirection(input.direction);
  const creditor = normalizeCreditor(input.creditor);

  validateAmount(input.initialAmount);
  const principalAmount = normalizePrincipalAmount(
    direction,
    input.initialAmount,
    input.principalAmount,
  );
  const interestRate = normalizeInterestRate(direction, input.interestRate);

  const now = new Date().toISOString();

  const record: LiabilityRecord = {
    creditor,
    initialAmount: input.initialAmount,
    direction,
    principalAmount,
    interestRate,
    note: input.note?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('liabilities', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateLiability(
  id: number,
  input: UpdateLiabilityInput
): Promise<Liability> {
  validateId(id);

  const existing = await getLiabilityById(id);

  if (!existing) {
    throw new Error('ไม่พบหนี้สินที่ต้องการแก้ไข');
  }

  const direction =
    input.direction === undefined
      ? normalizeDirection(existing.direction)
      : normalizeDirection(input.direction);

  const creditor =
    input.creditor === undefined
      ? existing.creditor
      : normalizeCreditor(input.creditor);

  const initialAmount =
    input.initialAmount === undefined
      ? existing.initialAmount
      : input.initialAmount;

  validateAmount(initialAmount);

  const rawPrincipal =
    input.principalAmount === undefined
      ? existing.principalAmount
      : input.principalAmount;
  const principalAmount = normalizePrincipalAmount(
    direction,
    initialAmount,
    rawPrincipal,
  );

  const rawRate =
    input.interestRate === undefined
      ? existing.interestRate
      : input.interestRate;
  const interestRate = normalizeInterestRate(direction, rawRate);

  const totalPaid = await calculateTotalPaid(id);

  if (initialAmount < totalPaid) {
    throw new Error(
      direction === 'owed_to_me'
        ? 'ยอดที่ต้องคืนทั้งหมดต้องไม่น้อยกว่ายอดที่ได้รับคืนไปแล้ว'
        : 'ยอดหนี้เริ่มต้นต้องไม่น้อยกว่ายอดที่ชำระไปแล้ว'
    );
  }

  const updated: LiabilityRecord = {
    ...existing,
    creditor,
    initialAmount,
    direction,
    principalAmount,
    interestRate,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('liabilities', updated);

  return updated;
}


export async function deleteLiability(id: number): Promise<void> {
  validateId(id);

  const existing = await getLiabilityById(id);

  if (!existing) {
    throw new Error('ไม่พบหนี้สินที่ต้องการลบ');
  }

  await runDatabaseTransaction(
    [
      'liabilities',
      'liabilityPayments',
      'liabilityPaymentImages',
      'attachments',
    ],
    'readwrite',
    (transaction, setResult) => {
      const liabilityStore = transaction.objectStore('liabilities');
      const paymentStore = transaction.objectStore('liabilityPayments');
      const imageStore = transaction.objectStore('liabilityPaymentImages');
      const attachmentStore = transaction.objectStore('attachments');

      let liabilityFound = false;
      let payments: LiabilityPaymentRecord[] = [];
      let images: LiabilityPaymentImageRecord[] = [];
      let attachments: AttachmentRecord[] = [];

      let pending = 4;

      const finishRequest = () => {
        pending -= 1;

        if (pending !== 0) {
          return;
        }

        if (!liabilityFound) {
          transaction.abort();
          return;
        }

        const paymentIds = new Set(
          payments
            .map((payment) => payment.id)
            .filter((paymentId): paymentId is number =>
              paymentId !== undefined
            )
        );

        for (const payment of payments) {
          if (payment.id !== undefined) {
            paymentStore.delete(payment.id);
          }
        }

        for (const image of images) {
          if (
            image.id !== undefined &&
            paymentIds.has(image.paymentId)
          ) {
            imageStore.delete(image.id);
          }
        }

        for (const attachment of attachments) {
          if (
            attachment.ownerType === 'liabilityPayment' &&
            paymentIds.has(attachment.ownerId) &&
            attachment.id !== undefined
          ) {
            attachmentStore.delete(attachment.id);
          }
        }

        liabilityStore.delete(id);
        setResult(undefined);
      };

      const liabilityRequest = liabilityStore.get(id);

      liabilityRequest.onsuccess = () => {
        liabilityFound = Boolean(liabilityRequest.result);
        finishRequest();
      };

      const paymentsRequest = paymentStore.getAll();

      paymentsRequest.onsuccess = () => {
        payments = (
          paymentsRequest.result as LiabilityPaymentRecord[]
        ).filter((payment) => payment.liabilityId === id);

        finishRequest();
      };

      const imagesRequest = imageStore.getAll();

      imagesRequest.onsuccess = () => {
        images = imagesRequest.result as LiabilityPaymentImageRecord[];
        finishRequest();
      };

      const attachmentsRequest = attachmentStore.getAll();

      attachmentsRequest.onsuccess = () => {
        attachments = attachmentsRequest.result as AttachmentRecord[];
        finishRequest();
      };
    }
  );
}

