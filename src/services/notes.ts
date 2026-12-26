
import {
  getAllNoteCategories,
  getNoteCategoryById,
  createNoteCategory,
  updateNoteCategory,
  deleteNoteCategory,
} from '../db/repositories/note-categories';

import {
  getAllNotes,
  getNotesByCategory,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
} from '../db/repositories/notes';

import type {
  CreateNoteCategoryInput,
  UpdateNoteCategoryInput,
} from '../db/repositories/note-categories';

import type {
  CreateNoteInput,
  UpdateNoteInput,
} from '../db/repositories/notes';

import type {
  NoteCategoryRecord,
  NoteRecord,
} from '../db/schema';

/**
 * Note category management
 */

export async function getNoteCategories(): Promise<
  NoteCategoryRecord[]
> {
  return getAllNoteCategories();
}

export async function getNoteCategory(
  id: number
): Promise<NoteCategoryRecord | null> {
  return (await getNoteCategoryById(id)) ?? null;
}

export async function addNoteCategory(
  input: CreateNoteCategoryInput
): Promise<number> {
  return createNoteCategory(input);
}

export async function editNoteCategory(
  id: number,
  input: UpdateNoteCategoryInput
): Promise<boolean> {
  return updateNoteCategory(id, input);
}

export async function removeNoteCategory(
  id: number
): Promise<boolean> {
  return deleteNoteCategory(id);
}

/**
 * Note management
 */

export async function getNotes(): Promise<NoteRecord[]> {
  return getAllNotes();
}

export async function getNotesInCategory(
  categoryId: number
): Promise<NoteRecord[]> {
  return getNotesByCategory(categoryId);
}

export async function getNote(
  id: number
): Promise<NoteRecord | null> {
  return (await getNoteById(id)) ?? null;
}

export async function addNote(
  input: CreateNoteInput
): Promise<number> {
  return createNote(input);
}

export async function editNote(
  id: number,
  input: UpdateNoteInput
): Promise<boolean> {
  return updateNote(id, input);
}

export async function removeNote(
  id: number
): Promise<boolean> {
  return deleteNote(id);
}

/**
 * Search notes by title or content.
 * Search is case-insensitive.
 */
export async function searchNotes(
  keyword: string
): Promise<NoteRecord[]> {
  const normalized = keyword.trim().toLocaleLowerCase();

  if (!normalized) {
    return getAllNotes();
  }

  const notes = await getAllNotes();

  return notes.filter((note) => {
    return (
      note.title.toLocaleLowerCase().includes(normalized) ||
      note.content.toLocaleLowerCase().includes(normalized)
    );
  });
}

/**
 * Count notes.
 */
export async function getNoteCount(): Promise<number> {
  const notes = await getAllNotes();
  return notes.length;
}

/**
 * Count notes in one category.
 */
export async function getNoteCountByCategory(
  categoryId: number
): Promise<number> {
  const notes = await getNotesByCategory(categoryId);
  return notes.length;
}
