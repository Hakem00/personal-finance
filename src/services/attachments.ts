
import {
  getAllAttachments,
  getAttachmentById,
  getAttachmentsByOwner,
  createAttachment,
  deleteAttachment,
  deleteAttachmentsByOwner,
} from '../db/repositories/attachments';

import type {
  AttachmentOwnerType,
  CreateAttachmentInput,
} from '../db/repositories/attachments';

import type {
  AttachmentRecord,
} from '../db/schema';

export type Attachment = AttachmentRecord;
export type { AttachmentOwnerType, CreateAttachmentInput };

/**
 * Get all attachments.
 */
export async function getAttachments(): Promise<Attachment[]> {
  return getAllAttachments();
}

/**
 * Get one attachment by ID.
 */
export async function getAttachment(
  id: number
): Promise<Attachment | null> {
  return (await getAttachmentById(id)) ?? null;
}

/**
 * Get attachments belonging to an owner.
 */
export async function getAttachmentsForOwner(
  ownerType: AttachmentOwnerType,
  ownerId: number
): Promise<Attachment[]> {
  return getAttachmentsByOwner(ownerType, ownerId);
}

/**
 * Add a new attachment.
 */
export async function addAttachment(
  input: CreateAttachmentInput
): Promise<number> {
  return createAttachment(input);
}

/**
 * Delete one attachment.
 */
export async function removeAttachment(
  id: number
): Promise<boolean> {
  return deleteAttachment(id);
}

/**
 * Delete all attachments belonging to an owner.
 * Returns the number of deleted records.
 */
export async function removeAttachmentsForOwner(
  ownerType: AttachmentOwnerType,
  ownerId: number
): Promise<number> {
  return deleteAttachmentsByOwner(ownerType, ownerId);
}

/**
 * Create a temporary URL for displaying a Blob.
 * This URL must never be stored in IndexedDB.
 */
export function createAttachmentUrl(
  blob: Blob
): string {
  if (!(blob instanceof Blob) || blob.size <= 0) {
    throw new Error('ไฟล์แนบไม่ถูกต้อง');
  }

  if (typeof URL.createObjectURL !== 'function') {
    throw new Error('เบราว์เซอร์ไม่รองรับการแสดงไฟล์แนบ');
  }

  return URL.createObjectURL(blob);
}

/**
 * Release a temporary object URL.
 */
export function revokeAttachmentUrl(
  objectUrl: string
): void {
  if (
    typeof objectUrl === 'string' &&
    objectUrl.startsWith('blob:') &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(objectUrl);
  }
}
