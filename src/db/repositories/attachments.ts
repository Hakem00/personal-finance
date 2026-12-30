
import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
} from "../operations";

import type { AttachmentRecord } from "../schema";

export type AttachmentOwnerType =
  AttachmentRecord["ownerType"];

export interface CreateAttachmentInput {
  ownerType: AttachmentOwnerType;
  ownerId: number;
  fileName: string;
  mimeType: string;
  blob: Blob;
}

function validateId(id: number, fieldName: string): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateFileName(fileName: string): string {
  const normalized = fileName.trim();

  if (!normalized) {
    throw new Error("Attachment file name is required.");
  }

  return normalized;
}

function validateMimeType(mimeType: string): string {
  const normalized = mimeType.trim();

  if (!normalized) {
    throw new Error("Attachment MIME type is required.");
  }

  return normalized;
}

function validateOwnerType(
  ownerType: string,
): asserts ownerType is AttachmentOwnerType {
  const validTypes: AttachmentOwnerType[] = [
    "transaction",
    "note",
    "diary",
    "liabilityPayment",
    "investment",
  ];

  if (!validTypes.includes(ownerType as AttachmentOwnerType)) {
    throw new Error("Invalid attachment owner type.");
  }
}

function sortAttachments(
  attachments: AttachmentRecord[],
): AttachmentRecord[] {
  return attachments.sort((a, b) => {
    const dateComparison =
      b.createdAt.localeCompare(a.createdAt);

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all attachments.
 */
export async function getAllAttachments(): Promise<
  AttachmentRecord[]
> {
  const attachments =
    await getAllRecords<AttachmentRecord>("attachments");

  return sortAttachments(attachments);
}

/**
 * Get one attachment by ID.
 */
export async function getAttachmentById(
  id: number,
): Promise<AttachmentRecord | undefined> {
  validateId(id, "id");

  return getRecord<AttachmentRecord>("attachments", id);
}

/**
 * Get attachments belonging to one owner.
 */
export async function getAttachmentsByOwner(
  ownerType: AttachmentOwnerType,
  ownerId: number,
): Promise<AttachmentRecord[]> {
  validateOwnerType(ownerType);
  validateId(ownerId, "ownerId");

  const attachments = await getAllRecords<AttachmentRecord>(
    "attachments",
  );

  return sortAttachments(
    attachments.filter(
      (attachment) =>
        attachment.ownerType === ownerType &&
        attachment.ownerId === ownerId,
    ),
  );
}

/**
 * Create an attachment.
 * The binary content is stored as a Blob in IndexedDB.
 */
export async function createAttachment(
  input: CreateAttachmentInput,
): Promise<number> {
  validateOwnerType(input.ownerType);
  validateId(input.ownerId, "ownerId");

  const fileName = validateFileName(input.fileName);
  const mimeType = validateMimeType(input.mimeType);

  if (!(input.blob instanceof Blob)) {
    throw new Error("Attachment data must be a Blob.");
  }

  if (input.blob.size <= 0) {
    throw new Error("Attachment file must not be empty.");
  }

  const now = new Date().toISOString();

  const record: Omit<AttachmentRecord, "id"> = {
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    fileName,
    mimeType,
    size: input.blob.size,
    blob: input.blob,
    createdAt: now,
  };

  const id = await addRecord("attachments", record);

  return Number(id);
}

/**
 * Delete one attachment by ID.
 */
export async function deleteAttachment(
  id: number,
): Promise<boolean> {
  validateId(id, "id");

  const existing = await getRecord<AttachmentRecord>(
    "attachments",
    id,
  );

  if (!existing) {
    return false;
  }

  await deleteRecord("attachments", id);

  return true;
}

/**
 * Delete all attachments belonging to one owner.
 */
export async function deleteAttachmentsByOwner(
  ownerType: AttachmentOwnerType,
  ownerId: number,
): Promise<number> {
  validateOwnerType(ownerType);
  validateId(ownerId, "ownerId");

  const attachments = await getAttachmentsByOwner(
    ownerType,
    ownerId,
  );

  if (attachments.length === 0) {
    return 0;
  }

  const { runDatabaseTransaction } = await import("../transactions");

  return runDatabaseTransaction<number>(
    ["attachments"],
    "readwrite",
    (transaction, setResult) => {
      const store = transaction.objectStore("attachments");

      for (const attachment of attachments) {
        if (attachment.id !== undefined) {
          store.delete(attachment.id);
        }
      }

      setResult(attachments.length);
    },
  );
}
