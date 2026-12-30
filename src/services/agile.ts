import {
  createAgileWork,
  deleteAgileWork,
  getAgileWorkById,
  getAllAgileWorks,
  renameAgileWorkGroup,
  updateAgileWork,
  type CreateAgileWorkInput,
  type UpdateAgileWorkInput,
} from '../db/repositories/agile-works';

import {
  createAgileSprint,
  deleteAgileSprint,
  getAgileSprintById,
  getAgileSprintsByWorkId,
  getAllAgileSprints,
  updateAgileSprint,
  type CreateAgileSprintInput,
  type UpdateAgileSprintInput,
} from '../db/repositories/agile-sprints';

import type {
  AgileSprintRecord,
  AgileSprintStatus,
  AgileWorkRecord,
} from '../db/schema';

export type AgileWork = AgileWorkRecord;
export type AgileSprint = AgileSprintRecord;

export type {
  AgileSprintStatus,
  CreateAgileSprintInput,
  CreateAgileWorkInput,
  UpdateAgileSprintInput,
  UpdateAgileWorkInput,
};

export interface AgileWorkSummary {
  totalSprints: number;
  todoCount: number;
  doingCount: number;
  doneCount: number;
  totalMinutes: number;
  completionPercentage: number;
}

const STATUS_CYCLE: AgileSprintStatus[] = ['todo', 'doing', 'done'];

export function getNextAgileSprintStatus(
  current: AgileSprintStatus,
): AgileSprintStatus {
  const index = STATUS_CYCLE.indexOf(current);
  if (index === -1) return 'todo';
  return STATUS_CYCLE[(index + 1) % STATUS_CYCLE.length];
}

export function getAgileWorkSummary(sprints: AgileSprint[]): AgileWorkSummary {
  let todoCount = 0;
  let doingCount = 0;
  let doneCount = 0;
  let totalMinutes = 0;

  for (const sprint of sprints) {
    if (sprint.status === 'todo') todoCount += 1;
    else if (sprint.status === 'doing') doingCount += 1;
    else if (sprint.status === 'done') doneCount += 1;

    if (
      Number.isFinite(sprint.timeSpentMinutes) &&
      sprint.timeSpentMinutes > 0
    ) {
      totalMinutes += sprint.timeSpentMinutes;
    }
  }

  const totalSprints = sprints.length;
  const completionPercentage =
    totalSprints > 0 ? Math.round((doneCount / totalSprints) * 100) : 0;

  return {
    totalSprints,
    todoCount,
    doingCount,
    doneCount,
    totalMinutes,
    completionPercentage,
  };
}

/**
 * Work (Project) operations
 */
export async function getAgileWorks(): Promise<AgileWork[]> {
  return getAllAgileWorks();
}

export async function getAgileWork(id: number): Promise<AgileWork | null> {
  return (await getAgileWorkById(id)) ?? null;
}

export async function addAgileWork(
  input: CreateAgileWorkInput,
): Promise<number> {
  return createAgileWork(input);
}

export async function editAgileWork(
  id: number,
  input: UpdateAgileWorkInput,
): Promise<boolean> {
  return updateAgileWork(id, input);
}

export async function removeAgileWork(id: number): Promise<boolean> {
  return deleteAgileWork(id);
}

export async function renameAgileGroup(
  oldGroupTitle: string,
  newGroupTitle: string,
): Promise<number> {
  return renameAgileWorkGroup(oldGroupTitle, newGroupTitle);
}

/**
 * Sprint operations (1 Work -> Many Sprints)
 */
export async function getAgileSprints(): Promise<AgileSprint[]> {
  return getAllAgileSprints();
}

export async function getAgileSprintsForWork(
  workId: number,
): Promise<AgileSprint[]> {
  return getAgileSprintsByWorkId(workId);
}

export async function getAgileSprint(id: number): Promise<AgileSprint | null> {
  return (await getAgileSprintById(id)) ?? null;
}

export async function addAgileSprint(
  input: CreateAgileSprintInput,
): Promise<number> {
  return createAgileSprint(input);
}

export async function editAgileSprint(
  id: number,
  input: UpdateAgileSprintInput,
): Promise<boolean> {
  return updateAgileSprint(id, input);
}

export async function removeAgileSprint(id: number): Promise<boolean> {
  return deleteAgileSprint(id);
}

export async function cycleAgileSprintStatus(
  sprint: AgileSprint,
): Promise<AgileSprintStatus> {
  if (sprint.id == null) {
    throw new Error('ไม่พบรหัส Sprint');
  }

  const nextStatus = getNextAgileSprintStatus(sprint.status);
  await updateAgileSprint(sprint.id, { status: nextStatus });
  return nextStatus;
}
