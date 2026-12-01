// Pure helpers that turn data the pages already have into chart rows. Display only; nothing here scores,
// flags or stores anything.
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@shared/taskTypes";

export interface StatusCount { status: TaskStatus; label: string; count: number }

/** Group totals per status, in board order (To do, In progress, In review, Done), zero counts kept. */
export function countTasksByStatus(tasks: ReadonlyArray<{ status: TaskStatus }>): StatusCount[] {
  return TASK_STATUSES.map((status) => ({
    status,
    label: TASK_STATUS_LABELS[status],
    count: tasks.filter((t) => t.status === status).length,
  }));
}

/** Same colour per status in every task chart. Always shown with its text label. */
export const TASK_STATUS_COLOR: Record<TaskStatus, string> = {
  TODO: "#475569",
  IN_PROGRESS: "#1d4ed8",
  IN_REVIEW: "#b45309",
  DONE: "#0f766e",
};
