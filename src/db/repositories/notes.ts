
import {
  addRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import { runDatabaseTransaction } from "../transactions";

import type {
  AttachmentRecord,
  NoteCategoryRecord,
  NoteRecord,
} from "../schema";

export interface CreateNoteInput {
  title: string;
  content: string;
  categoryId?: number | null;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  categoryId?: number | null;
}

function validateId(id: number, fieldName: string): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateTitle(title: string): string {
  const normalized = title.trim();

  if (!normalized) {
    throw new Error("Note title is required.");
  }

  return normalized;
}

function validateContent(content: string): string {
  const normalized = content.trim();

  if (!normalized) {
    throw new Error("Note content is required.");
  }

  return normalized;
}

async function validateCategory(
  categoryId: number | null | undefined,
): Promise<void> {
  if (categoryId === undefined || categoryId === null) {
    return;
  }

  validateId(categoryId, "categoryId");

  const category = await getRecord<NoteCategoryRecord>(
    "noteCategories",
    categoryId,
  );

  if (!category) {
    throw new Error("Note category not found.");
  }
}

function sortNotes(notes: NoteRecord[]): NoteRecord[] {
  return notes.sort((a, b) => {
    const dateComparison =
      b.createdAt.localeCompare(a.createdAt);

    if (dateComparison !== 0) {
      return dateComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all notes.
 */
export async function getAllNotes(): Promise<NoteRecord[]> {
  const notes = await getAllRecords<NoteRecord>("notes");

  return sortNotes(notes);
}

/**
 * Get notes belonging to one category.
 */
export async function getNotesByCategory(
  categoryId: number,
): Promise<NoteRecord[]> {
  validateId(categoryId, "categoryId");

  const notes = await getAllNotes();

  return notes.filter((note) => note.categoryId === categoryId);
}

/**
 * Get one note by ID.
 */
export async function getNoteById(
  id: number,
): Promise<NoteRecord | undefined> {
  validateId(id, "id");

  return getRecord<NoteRecord>("notes", id);
}

/**
 * Create a note.
 */
export async function createNote(
  input: CreateNoteInput,
): Promise<number> {
  const title = validateTitle(input.title);
  const content = validateContent(input.content);

  await validateCategory(input.categoryId);

  const now = new Date().toISOString();

  const record: Omit<NoteRecord, "id"> = {
    title,
    content,
    categoryId: input.categoryId ?? null,
    imageUri: null,
    imageAttachmentId: null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord("notes", record);

  return Number(id);
}

/**
 * Update an existing note.
 */
export async function updateNote(
  id: number,
  input: UpdateNoteInput,
): Promise<boolean> {
  validateId(id, "id");

  const existing = await getRecord<NoteRecord>("notes", id);

  if (!existing) {
    return false;
  }

  const title =
    input.title === undefined
      ? existing.title
      : validateTitle(input.title);

  const content =
    input.content === undefined
      ? existing.content
      : validateContent(input.content);

  const categoryId =
    input.categoryId === undefined
      ? existing.categoryId
      : input.categoryId;

  await validateCategory(categoryId);

  const updatedRecord: NoteRecord = {
    ...existing,
    title,
    content,
    categoryId,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("notes", updatedRecord);

  return true;
}

/**
 * Delete a note and its related attachments.
 * Both stores are updated in one database transaction.
 */
export async function deleteNote(
  id: number,
): Promise<boolean> {
  validateId(id, "id");

  const existing = await getRecord<NoteRecord>("notes", id);

  if (!existing) {
    return false;
  }

  const attachments =
    await getAllRecords<AttachmentRecord>("attachments");

  const relatedAttachments = attachments.filter(
    (attachment) =>
      attachment.ownerType === "note" &&
      attachment.ownerId === id,
  );

  return runDatabaseTransaction<boolean>(
    ["notes", "attachments"],
    "readwrite",
    (transaction, setResult) => {
      const notesStore = transaction.objectStore("notes");
      const attachmentsStore =
        transaction.objectStore("attachments");

      for (const attachment of relatedAttachments) {
        if (attachment.id !== undefined) {
          attachmentsStore.delete(attachment.id);
        }
      }

      notesStore.delete(id);

      setResult(true);
    },
  );
}
