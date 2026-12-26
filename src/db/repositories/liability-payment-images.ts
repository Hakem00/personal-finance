
import {
  getAllRecords,
  getRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type {
  LiabilityPaymentRecord,
  LiabilityPaymentImageRecord,
  AttachmentRecord,
} from '../schema';

export type LiabilityPaymentImage = LiabilityPaymentImageRecord;

export interface LiabilityPaymentImageWithFile {
  image: LiabilityPaymentImage;
  blob: Blob | null;
}

export interface AddLiabilityPaymentImageInput {
  paymentId: number;
  file: Blob;
  fileName: string;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('รหัสข้อมูลไม่ถูกต้อง');
  }
}

function validateFile(file: Blob): void {
  if (!(file instanceof Blob) || file.size <= 0) {
    throw new Error('ไฟล์รูปภาพไม่ถูกต้องหรือไม่มีข้อมูล');
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
  }
}

function normalizeFileName(fileName: string): string {
  if (typeof fileName !== 'string' || !fileName.trim()) {
    throw new Error('กรุณาระบุชื่อไฟล์รูปภาพ');
  }

  return fileName.trim();
}

export async function getLiabilityPaymentImages(
  paymentId: number
): Promise<LiabilityPaymentImageWithFile[]> {
  validateId(paymentId);

  const records =
    await getAllRecords<LiabilityPaymentImageRecord>(
      'liabilityPaymentImages'
    );

  const images = records.filter(
    (image) => image.paymentId === paymentId
  );

  const results = await Promise.all(
    images.map(async (image) => {
      let blob: Blob | null = null;

      if (image.attachmentId != null) {
        const attachment = await getRecord<AttachmentRecord>(
          'attachments',
          image.attachmentId
        );

        blob = attachment?.blob ?? null;
      }

      return {
        image,
        blob,
      };
    })
  );

  return results.sort(
    (a, b) =>
      new Date(a.image.createdAt).getTime() -
      new Date(b.image.createdAt).getTime()
  );
}

export async function getLiabilityPaymentImageById(
  id: number
): Promise<LiabilityPaymentImageWithFile | null> {
  validateId(id);

  const image = await getRecord<LiabilityPaymentImageRecord>(
    'liabilityPaymentImages',
    id
  );

  if (!image) {
    return null;
  }

  let blob: Blob | null = null;

  if (image.attachmentId != null) {
    const attachment = await getRecord<AttachmentRecord>(
      'attachments',
      image.attachmentId
    );

    blob = attachment?.blob ?? null;
  }

  return {
    image,
    blob,
  };
}

export async function addLiabilityPaymentImage(
  input: AddLiabilityPaymentImageInput
): Promise<LiabilityPaymentImage> {
  validateId(input.paymentId);
  validateFile(input.file);

  const fileName = normalizeFileName(input.fileName);

  const payment = await getRecord<LiabilityPaymentRecord>(
    'liabilityPayments',
    input.paymentId
  );

  if (!payment) {
    throw new Error('ไม่พบประวัติการชำระหนี้');
  }

  const now = new Date().toISOString();

  return runDatabaseTransaction(
    ['liabilityPaymentImages', 'attachments'],
    'readwrite',
    (transaction, setResult) => {
      const imageStore = transaction.objectStore(
        'liabilityPaymentImages'
      );

      const attachmentStore = transaction.objectStore('attachments');

      const attachment: AttachmentRecord = {
        ownerType: 'liabilityPayment',
        ownerId: input.paymentId,
        fileName,
        mimeType: input.file.type || 'application/octet-stream',
        size: input.file.size,
        blob: input.file,
        createdAt: now,
      };

      const attachmentRequest = attachmentStore.add(attachment);

      attachmentRequest.onsuccess = () => {
        const attachmentId = Number(attachmentRequest.result);

        const image: LiabilityPaymentImageRecord = {
          paymentId: input.paymentId,
          imageUri: '',
          attachmentId,
          createdAt: now,
        };

        const imageRequest = imageStore.add(image);

        imageRequest.onsuccess = () => {
          setResult({
            ...image,
            id: Number(imageRequest.result),
          });
        };
      };
    }
  );
}

export async function deleteLiabilityPaymentImage(
  id: number
): Promise<void> {
  validateId(id);

  const existing = await getLiabilityPaymentImageById(id);

  if (!existing) {
    throw new Error('ไม่พบรูปภาพที่ต้องการลบ');
  }

  await runDatabaseTransaction(
    ['liabilityPaymentImages', 'attachments'],
    'readwrite',
    (transaction, setResult) => {
      const imageStore = transaction.objectStore(
        'liabilityPaymentImages'
      );

      const attachmentStore = transaction.objectStore('attachments');

      const imageRequest = imageStore.get(id);

      imageRequest.onsuccess = () => {
        const image = imageRequest.result as
          | LiabilityPaymentImageRecord
          | undefined;

        if (!image) {
          transaction.abort();
          return;
        }

        if (image.attachmentId != null) {
          attachmentStore.delete(image.attachmentId);
        }

        imageStore.delete(id);
        setResult(undefined);
      };
    }
  );
}
