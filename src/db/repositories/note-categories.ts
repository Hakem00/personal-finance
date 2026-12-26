
import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from "../operations";

import { runDatabaseTransaction } from "../transactions";

import type {
  NoteCategoryRecord,
  NoteRecord,
} from "../schema";

const MAX_CATEGORY_NAME_LENGTH = 100;

export interface CreateNoteCategoryInput {
  name: string;
}

export interface UpdateNoteCategoryInput {
  name: string;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("ID must be a positive safe integer.");
  }
}

function validateName(name: string): string {
  const normalized = name.trim();

  if (!normalized) {
    throw new Error("Category name is required.");
  }

  if (normalized.length > MAX_CATEGORY_NAME_LENGTH) {
    throw new Error(
      `Category name must not exceed ${MAX_CATEGORY_NAME_LENGTH} characters.`,
    );
  }

  return normalized;
}

function sortCategories(
  categories: NoteCategoryRecord[],
): NoteCategoryRecord[] {
  return categories.sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

/**
 * Get all note categories.
 */
export async function getAllNoteCategories(): Promise<
  NoteCategoryRecord[]
> {
  const categories =
    await getAllRecords<NoteCategoryRecord>("noteCategories");

  return sortCategories(categories);
}

/**
 * Get one note category by ID.
 */
export async function getNoteCategoryById(
  id: number,
): Promise<NoteCategoryRecord | undefined> {
  validateId(id);

  return getRecord<NoteCategoryRecord>("noteCategories", id);
}

/**
 * Create a note category.
 * Category names are unique regardless of letter case.
 */
export async function createNoteCategory(
  input: CreateNoteCategoryInput,
): Promise<number> {
  const name = validateName(input.name);

  const categories =
    await getAllRecords<NoteCategoryRecord>("noteCategories");

  const duplicate = categories.some(
    (category) =>
      category.name.toLocaleLowerCase() ===
      name.toLocaleLowerCase(),
  );

  if (duplicate) {
    throw new Error("A note category with this name already exists.");
  }

  const now = new Date().toISOString();

  const record: Omit<NoteCategoryRecord, "id"> = {
    name,
    isSystem: 0,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord("noteCategories", record);

  return Number(id);
}

/**
 * Update a user-created note category.
 * System categories cannot be edited.
 */
export async function updateNoteCategory(
  id: number,
  input: UpdateNoteCategoryInput,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<NoteCategoryRecord>(
    "noteCategories",
    id,
  );

  if (!existing) {
    return false;
  }

  if (existing.isSystem === 1) {
    throw new Error("System note categories cannot be edited.");
  }

  const name = validateName(input.name);

  const categories =
    await getAllRecords<NoteCategoryRecord>("noteCategories");

  const duplicate = categories.some(
    (category) =>
      category.id !== id &&
      category.name.toLocaleLowerCase() ===
        name.toLocaleLowerCase(),
  );

  if (duplicate) {
    throw new Error("A note category with this name already exists.");
  }

  const updatedRecord: NoteCategoryRecord = {
    ...existing,
    name,
    updatedAt: new Date().toISOString(),
  };

  await putRecord("noteCategories", updatedRecord);

  return true;
}

/**
 * Delete a user-created note category.
 * Existing notes are retained and their categoryId is set to null.
 */
export async function deleteNoteCategory(
  id: number,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<NoteCategoryRecord>(
    "noteCategories",
    id,
  );

  if (!existing) {
    return false;
  }

  if (existing.isSystem === 1) {
    throw new Error("System note categories cannot be deleted.");
  }

  const notes = await getAllRecords<NoteRecord>("notes");

  const relatedNotes = notes.filter(
    (note) => note.categoryId === id,
  );

  return runDatabaseTransaction<boolean>(
    ["noteCategories", "notes"],
    "readwrite",
    (transaction, setResult) => {
      const categoryStore =
        transaction.objectStore("noteCategories");
      const noteStore = transaction.objectStore("notes");

      for (const note of relatedNotes) {
        if (note.id !== undefined) {
          noteStore.put({
            ...note,
            categoryId: null,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      categoryStore.delete(id);

      setResult(true);
    },
  );
}
