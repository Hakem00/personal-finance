import {
  addRecord,
  deleteRecord,
  getAllRecords,
  getRecord,
  putRecord,
} from '../operations';

import type {
  AgileSprintRecord,
  AgileSprintStatus,
  AgileWorkRecord,
} from '../schema';

export interface CreateAgileSprintInput {
  workId: number;
  sprintNumber?: number;
  name: string;
  status?: AgileSprintStatus;
  timeSpentMinutes?: number;
  dueDate?: string | null;
  progressNote?: string | null;
  blockerNote?: string | null;
  solutionNote?: string | null;
  nextStepNote?: string | null;
}

export interface UpdateAgileSprintInput {
  sprintNumber?: number;
  name?: string;
  status?: AgileSprintStatus;
  timeSpentMinutes?: number;
  dueDate?: string | null;
  progressNote?: string | null;
  blockerNote?: string | null;
  solutionNote?: string | null;
  nextStepNote?: string | null;
}

const VALID_STATUSES: AgileSprintStatus[] = ['todo', 'doing', 'done'];

function validateId(id: number, fieldName = 'ID'): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer.`);
  }
}

function validateName(name: string): string {
  const normalized = name.trim();

  if (!normalized) {
    throw new Error('กรุณาระบุหัวข้อ Sprint');
  }

  return normalized;
}

function validateSprintNumber(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('ลำดับ Sprint ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป');
  }

  return value;
}

function validateStatus(status: AgileSprintStatus): AgileSprintStatus {
  if (!VALID_STATUSES.includes(status)) {
    throw new Error('สถานะไม่ถูกต้อง');
  }

  return status;
}

function validateTimeSpentMinutes(minutes: number): number {
  if (!Number.isSafeInteger(minutes) || minutes < 0) {
    throw new Error('เวลาที่ใช้ต้องเป็นจำนวนเต็มตั้งแต่ 0 นาทีขึ้นไป');
  }

  return minutes;
}

function normalizeOptionalDate(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (Number.isNaN(Date.parse(normalized))) {
    throw new Error('วันที่กำหนดเสร็จไม่ถูกต้อง');
  }

  return normalized;
}

function normalizeOptionalText(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = value.trim();
  return normalized || null;
}

function normalizeRecord(raw: AgileSprintRecord): AgileSprintRecord {
  const status: AgileSprintStatus = VALID_STATUSES.includes(raw.status)
    ? raw.status
    : 'todo';

  return {
    ...raw,
    sprintNumber:
      Number.isSafeInteger(raw.sprintNumber) && raw.sprintNumber > 0
        ? raw.sprintNumber
        : 1,
    status,
    timeSpentMinutes:
      Number.isSafeInteger(raw.timeSpentMinutes) && raw.timeSpentMinutes >= 0
        ? raw.timeSpentMinutes
        : 0,
    dueDate: raw.dueDate ?? null,
    progressNote: raw.progressNote ?? null,
    blockerNote: raw.blockerNote ?? null,
    solutionNote: raw.solutionNote ?? null,
    nextStepNote: raw.nextStepNote ?? null,
  };
}

function sortSprints(sprints: AgileSprintRecord[]): AgileSprintRecord[] {
  return sprints.sort((a, b) => {
    if (a.sprintNumber !== b.sprintNumber) {
      return a.sprintNumber - b.sprintNumber;
    }

    return (a.id ?? 0) - (b.id ?? 0);
  });
}

/**
 * Get all sprints linked to valid works.
 */
export async function getAllAgileSprints(): Promise<AgileSprintRecord[]> {
  const sprints = await getAllRecords<AgileSprintRecord>('agileSprints');
  return sortSprints(
    sprints
      .filter((item) => typeof item.workId === 'number' && item.workId > 0)
      .map(normalizeRecord),
  );
}

/**
 * Get all sprints belonging to one work, ordered Sprint 1, 2, 3...
 */
export async function getAgileSprintsByWorkId(
  workId: number,
): Promise<AgileSprintRecord[]> {
  validateId(workId, 'workId');
  const all = await getAllAgileSprints();
  return all.filter((sprint) => sprint.workId === workId);
}

/**
 * Get one sprint by ID.
 */
export async function getAgileSprintById(
  id: number,
): Promise<AgileSprintRecord | undefined> {
  validateId(id);
  const record = await getRecord<AgileSprintRecord>('agileSprints', id);
  return record ? normalizeRecord(record) : undefined;
}

/**
 * Create a new sprint under a work.
 */
export async function createAgileSprint(
  input: CreateAgileSprintInput,
): Promise<number> {
  validateId(input.workId, 'workId');

  const parentWork = await getRecord<AgileWorkRecord>(
    'agileWorks',
    input.workId,
  );
  if (!parentWork) {
    throw new Error('ไม่พบงานที่เลือก');
  }

  const existingInWork = await getAgileSprintsByWorkId(input.workId);
  const nextNumber =
    existingInWork.length > 0
      ? Math.max(...existingInWork.map((s) => s.sprintNumber)) + 1
      : 1;

  const sprintNumber = validateSprintNumber(input.sprintNumber ?? nextNumber);
  const name = validateName(input.name);
  const status = validateStatus(input.status ?? 'todo');
  const timeSpentMinutes = validateTimeSpentMinutes(
    input.timeSpentMinutes ?? 0,
  );
  const dueDate = normalizeOptionalDate(input.dueDate);

  const now = new Date().toISOString();

  const record: Omit<AgileSprintRecord, 'id'> = {
    workId: input.workId,
    sprintNumber,
    name,
    status,
    timeSpentMinutes,
    dueDate,
    progressNote: normalizeOptionalText(input.progressNote),
    blockerNote: normalizeOptionalText(input.blockerNote),
    solutionNote: normalizeOptionalText(input.solutionNote),
    nextStepNote: normalizeOptionalText(input.nextStepNote),
    createdAt: now,
    updatedAt: now,
  };

  const id = await addRecord('agileSprints', record);
  return Number(id);
}

/**
 * Update an existing sprint.
 */
export async function updateAgileSprint(
  id: number,
  input: UpdateAgileSprintInput,
): Promise<boolean> {
  validateId(id);

  const rawExisting = await getRecord<AgileSprintRecord>('agileSprints', id);
  if (!rawExisting) {
    return false;
  }

  const existing = normalizeRecord(rawExisting);

  const sprintNumber =
    input.sprintNumber === undefined
      ? existing.sprintNumber
      : validateSprintNumber(input.sprintNumber);

  const name =
    input.name === undefined ? existing.name : validateName(input.name);

  const status =
    input.status === undefined
      ? existing.status
      : validateStatus(input.status);

  const timeSpentMinutes =
    input.timeSpentMinutes === undefined
      ? existing.timeSpentMinutes
      : validateTimeSpentMinutes(input.timeSpentMinutes);

  const dueDate =
    input.dueDate === undefined
      ? existing.dueDate
      : normalizeOptionalDate(input.dueDate);

  const updatedRecord: AgileSprintRecord = {
    ...existing,
    sprintNumber,
    name,
    status,
    timeSpentMinutes,
    dueDate,
    progressNote:
      input.progressNote === undefined
        ? existing.progressNote
        : normalizeOptionalText(input.progressNote),
    blockerNote:
      input.blockerNote === undefined
        ? existing.blockerNote
        : normalizeOptionalText(input.blockerNote),
    solutionNote:
      input.solutionNote === undefined
        ? existing.solutionNote
        : normalizeOptionalText(input.solutionNote),
    nextStepNote:
      input.nextStepNote === undefined
        ? existing.nextStepNote
        : normalizeOptionalText(input.nextStepNote),
    updatedAt: new Date().toISOString(),
  };

  await putRecord('agileSprints', updatedRecord);
  return true;
}

/**
 * Delete a sprint by ID.
 */
export async function deleteAgileSprint(id: number): Promise<boolean> {
  validateId(id);

  const existing = await getRecord<AgileSprintRecord>('agileSprints', id);
  if (!existing) {
    return false;
  }

  await deleteRecord('agileSprints', id);
  return true;
}
