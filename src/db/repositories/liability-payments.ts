
import {
  getAllRecords,
  getRecord,
  addRecord,
  putRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  LiabilityPaymentRecord,
  LiabilityPaymentImageRecord,
  AttachmentRecord,
  LiabilityRecord,
} from '../schema';

export type LiabilityPayment = LiabilityPaymentRecord;

export interface CreateLiabilityPaymentInput {
  liabilityId: number;
  amount: number;
  note?: string | null;
  paidAt: string;
}

export interface UpdateLiabilityPaymentInput {
  amount?: number;
  note?: string | null;
  paidAt?: string;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสข้อมูลไม่ถูกต้อง');
  }
}

function validateAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('จำนวนเงินต้องเป็นจำนวนเต็มบวกในหน่วยสตางค์');
  }
}

function validateDate(date: string): void {
  if (
    typeof date !== 'string' ||
    !date.trim() ||
    Number.isNaN(Date.parse(date))
  ) {
    throw new Error('วันที่ชำระเงินไม่ถูกต้อง');
  }
}

async function getTotalPaid(
  liabilityId: number,
  excludePaymentId?: number
): Promise<number> {
  const payments =
    await getAllRecords<LiabilityPaymentRecord>('liabilityPayments');

  return payments
    .filter(
      (payment) =>
        payment.liabilityId === liabilityId &&
        payment.id !== excludePaymentId
    )
    .reduce((total, payment) => total + payment.amount, 0);
}

async function validatePaymentAmount(
  liabilityId: number,
  amount: number,
  excludePaymentId?: number
): Promise<void> {
  const liability = await getRecord<LiabilityRecord>(
    'liabilities',
    liabilityId
  );

  if (!liability) {
    throw new Error('ไม่พบข้อมูลหนี้สิน');
  }

  const totalPaid = await getTotalPaid(
    liabilityId,
    excludePaymentId
  );

  if (totalPaid + amount > liability.initialAmount) {
    throw new Error('ยอดชำระรวมต้องไม่เกินยอดหนี้คงเหลือ');
  }
}

export async function getAllLiabilityPayments(): Promise<
  LiabilityPayment[]
> {
  const records =
    await getAllRecords<LiabilityPaymentRecord>('liabilityPayments');

  return records.sort(
    (a, b) =>
      new Date(b.paidAt).getTime() -
      new Date(a.paidAt).getTime()
  );
}

export async function getLiabilityPayments(
  liabilityId: number
): Promise<LiabilityPayment[]> {
  validateId(liabilityId);

  const records =
    await getAllRecords<LiabilityPaymentRecord>('liabilityPayments');

  return records
    .filter((payment) => payment.liabilityId === liabilityId)
    .sort(
      (a, b) =>
        new Date(b.paidAt).getTime() -
        new Date(a.paidAt).getTime()
    );
}

export async function getLiabilityPaymentById(
  id: number
): Promise<LiabilityPayment | null> {
  validateId(id);

  const record = await getRecord<LiabilityPaymentRecord>(
    'liabilityPayments',
    id
  );

  return record ?? null;
}

export async function createLiabilityPayment(
  input: CreateLiabilityPaymentInput
): Promise<LiabilityPayment> {
  validateId(input.liabilityId);
  validateAmount(input.amount);
  validateDate(input.paidAt);

  await validatePaymentAmount(input.liabilityId, input.amount);

  const now = new Date().toISOString();

  const record: LiabilityPaymentRecord = {
    liabilityId: input.liabilityId,
    amount: input.amount,
    note: input.note?.trim() || null,
    paidAt: input.paidAt,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('liabilityPayments', record);

  return {
    ...record,
    id: Number(id),
  };
}

export async function updateLiabilityPayment(
  id: number,
  input: UpdateLiabilityPaymentInput
): Promise<LiabilityPayment> {
  validateId(id);

  const existing = await getLiabilityPaymentById(id);

  if (!existing) {
    throw new Error('ไม่พบประวัติการชำระที่ต้องการแก้ไข');
  }

  const amount = input.amount ?? existing.amount;
  const paidAt = input.paidAt ?? existing.paidAt;

  validateAmount(amount);
  validateDate(paidAt);

  await validatePaymentAmount(
    existing.liabilityId,
    amount,
    id
  );

  const updated: LiabilityPaymentRecord = {
    ...existing,
    amount,
    paidAt,
    note:
      input.note === undefined
        ? existing.note
        : input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('liabilityPayments', updated);

  return updated;
}

export async function deleteLiabilityPayment(
  id: number
): Promise<void> {
  validateId(id);

  const existing = await getLiabilityPaymentById(id);

  if (!existing) {
    throw new Error('ไม่พบประวัติการชำระที่ต้องการลบ');
  }

  await runDatabaseTransaction(
    [
      'liabilityPayments',
      'liabilityPaymentImages',
      'attachments',
    ],
    'readwrite',
    (transaction, setResult) => {
      const paymentStore = transaction.objectStore('liabilityPayments');
      const imageStore = transaction.objectStore('liabilityPaymentImages');
      const attachmentStore = transaction.objectStore('attachments');

      let paymentFound = false;
      let images: LiabilityPaymentImageRecord[] = [];
      let attachments: AttachmentRecord[] = [];

      let pending = 3;

      const finishRequest = () => {
        pending -= 1;

        if (pending !== 0) {
          return;
        }

        if (!paymentFound) {
          transaction.abort();
          return;
        }

        for (const image of images) {
          if (image.id !== undefined) {
            imageStore.delete(image.id);
          }
        }

        for (const attachment of attachments) {
          if (
            attachment.ownerType === 'liabilityPayment' &&
            attachment.ownerId === id &&
            attachment.id !== undefined
          ) {
            attachmentStore.delete(attachment.id);
          }
        }

        paymentStore.delete(id);
        setResult(undefined);
      };

      const paymentRequest = paymentStore.get(id);

      paymentRequest.onsuccess = () => {
        paymentFound = Boolean(paymentRequest.result);
        finishRequest();
      };

      const imagesRequest = imageStore.getAll();

      imagesRequest.onsuccess = () => {
        images = (
          imagesRequest.result as LiabilityPaymentImageRecord[]
        ).filter((image) => image.paymentId === id);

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
