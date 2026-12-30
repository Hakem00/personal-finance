import {
  addRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from '../operations';

import { runDatabaseTransaction } from '../transactions';

import type { AgileSprintRecord, AgileWorkRecord } from '../schema';

export interface CreateAgileWorkInput {
  groupTitle?: string | null;
  title: string;
  description?: string | null;
}

export interface UpdateAgileWorkInput {
  groupTitle?: string | null;
  title?: string;
  description?: string | null;
}

function validateId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('ID must be a positive safe integer.');
  }
}

function validateTitle(title: string): string {
  const normalized = title.trim();

  if (!normalized) {
    throw new Error('กรุณาระบุชื่องาน');
  }

  return normalized;
}

function sortWorks(works: AgileWorkRecord[]): AgileWorkRecord[] {
  return works.sort((a, b) => {
    const createdComparison = b.createdAt.localeCompare(a.createdAt);
    if (createdComparison !== 0) {
      return createdComparison;
    }

    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/**
 * Get all agile works, newest first.
 */
export async function getAllAgileWorks(): Promise<AgileWorkRecord[]> {
  const works = await getAllRecords<AgileWorkRecord>('agileWorks');
  return sortWorks(works);
}

/**
 * Get one agile work by ID.
 */
export async function getAgileWorkById(
  id: number,
): Promise<AgileWorkRecord | undefined> {
  validateId(id);
  return getRecord<AgileWorkRecord>('agileWorks', id);
}

/**
 * Create a new agile work.
 */
export async function createAgileWork(
  input: CreateAgileWorkInput,
): Promise<number> {
  const title = validateTitle(input.title);
  const now = new Date().toISOString();

  const record: Omit<AgileWorkRecord, 'id'> = {
    groupTitle: input.groupTitle?.trim() || null,
    title,
    description: input.description?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('agileWorks', record);
  return Number(id);
}

/**
 * Update an existing agile work.
 */
export async function updateAgileWork(
  id: number,
  input: UpdateAgileWorkInput,
): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<AgileWorkRecord>('agileWorks', id);
  if (!existing) {
    return false;
  }

  const title =
    input.title === undefined ? existing.title : validateTitle(input.title);

  const updatedRecord: AgileWorkRecord = {
    ...existing,
    groupTitle:
      input.groupTitle === undefined
        ? existing.groupTitle ?? null
        : input.groupTitle?.trim() || null,
    title,
    description:
      input.description === undefined
        ? existing.description
        : input.description?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  await putRecord('agileWorks', updatedRecord);
  return true;
}

/**
 * Rename a top-level group (Epic) across all sub-works belonging to it.
 */
export async function renameAgileWorkGroup(
  oldGroupTitle: string,
  newGroupTitle: string,
): Promise<number> {
  const cleanNext = newGroupTitle.trim();
  if (!cleanNext) {
    throw new Error('กรุณาระบุชื่อหัวข้อใหญ่');
  }

  const works = await getAllAgileWorks();
  const normalizedOld = oldGroupTitle.trim();
  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const work of works) {
    const currentGroup = (work.groupTitle ?? '').trim() || 'ทั่วไป';
    if (currentGroup === normalizedOld && work.id != null) {
      await putRecord('agileWorks', {
        ...work,
        groupTitle: cleanNext,
        updatedAt: now,
      });
      updatedCount += 1;
    }
  }

  return updatedCount;
}

/**
 * Delete an agile work and all its sprints atomically.
 */
export async function deleteAgileWork(id: number): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<AgileWorkRecord>('agileWorks', id);
  if (!existing) {
    return false;
  }

  const allSprints = await getAllRecords<AgileSprintRecord>('agileSprints');
  const relatedSprints = allSprints.filter((sprint) => sprint.workId === id);

  return runDatabaseTransaction<boolean>(
    ['agileWorks', 'agileSprints'],
    'readwrite',
    (transaction, setResult) => {
      const workStore = transaction.objectStore('agileWorks');
      const sprintStore = transaction.objectStore('agileSprints');

      for (const sprint of relatedSprints) {
        if (sprint.id !== undefined) {
          sprintStore.delete(sprint.id);
        }
      }

      workStore.delete(id);
      setResult(true);
    },
  );
}
