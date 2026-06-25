import type { HumanFeedback, TaskStatus } from "./types";

export const TASK_FEEDBACK_STORAGE_KEY = "shelfsignal:task-feedback:v1";
export const TASK_FEEDBACK_NOTICE =
  "Demo task feedback is stored only in this browser. Clearing browser data removes it.";

export type FeedbackOutcome =
  | "CONFIRMED_INVENTORY_DISCREPANCY"
  | "CONFIRMED_BACKROOM_MISALLOCATION"
  | "FALSE_ALERT"
  | "RESOLVED";

export interface StoredTaskFeedback {
  taskId: string;
  status: Extract<TaskStatus, "CONFIRMED" | "RESOLVED">;
  outcome: FeedbackOutcome;
  feedback: HumanFeedback;
}

export interface FeedbackInput {
  taskId: string;
  actualShelfQty: number;
  actualBackroomQty: number;
  staffNote: string;
  confirmedAt: string;
  confirmedBy: string;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | undefined {
  return typeof window === "undefined" ? undefined : window.localStorage;
}

export function classifyTaskFeedback(
  input: FeedbackInput,
  systemOnHand: number,
): Pick<StoredTaskFeedback, "status" | "outcome"> {
  if (input.actualShelfQty === 0 && input.actualBackroomQty === 0 && systemOnHand > 0) {
    return {
      status: "CONFIRMED",
      outcome: "CONFIRMED_INVENTORY_DISCREPANCY",
    };
  }
  if (input.actualShelfQty === 0 && input.actualBackroomQty > 0) {
    return {
      status: "CONFIRMED",
      outcome: "CONFIRMED_BACKROOM_MISALLOCATION",
    };
  }
  if (input.actualShelfQty > 0) {
    const falseAlert = /\b(false alert|false positive|not an issue)\b/i.test(
      input.staffNote,
    );
    return {
      status: "RESOLVED",
      outcome: falseAlert ? "FALSE_ALERT" : "RESOLVED",
    };
  }
  return { status: "RESOLVED", outcome: "RESOLVED" };
}

export function createStoredTaskFeedback(
  input: FeedbackInput,
  systemOnHand: number,
): StoredTaskFeedback {
  if (
    !Number.isFinite(input.actualShelfQty) ||
    !Number.isFinite(input.actualBackroomQty) ||
    input.actualShelfQty < 0 ||
    input.actualBackroomQty < 0
  ) {
    throw new Error("Physical quantities must be non-negative numbers.");
  }
  if (!input.confirmedBy.trim()) {
    throw new Error("Reviewer name or initials are required.");
  }
  const confirmedAt = new Date(input.confirmedAt);
  if (Number.isNaN(confirmedAt.getTime())) {
    throw new Error("A valid confirmation timestamp is required.");
  }

  return {
    taskId: input.taskId,
    ...classifyTaskFeedback(input, systemOnHand),
    feedback: {
      taskId: input.taskId,
      actualShelfQty: input.actualShelfQty,
      actualBackroomQty: input.actualBackroomQty,
      staffNote: input.staffNote.trim(),
      confirmedAt: confirmedAt.toISOString(),
      confirmedBy: input.confirmedBy.trim(),
    },
  };
}

export function readTaskFeedback(
  storage: StorageLike | undefined = browserStorage(),
): Record<string, StoredTaskFeedback> {
  if (!storage) return {};
  try {
    const value = storage.getItem(TASK_FEEDBACK_STORAGE_KEY);
    return value ? (JSON.parse(value) as Record<string, StoredTaskFeedback>) : {};
  } catch {
    return {};
  }
}

export function saveTaskFeedback(
  record: StoredTaskFeedback,
  storage: StorageLike | undefined = browserStorage(),
): Record<string, StoredTaskFeedback> {
  if (!storage) return {};
  const records = { ...readTaskFeedback(storage), [record.taskId]: record };
  storage.setItem(TASK_FEEDBACK_STORAGE_KEY, JSON.stringify(records));
  return records;
}

export function clearTaskFeedback(
  storage: StorageLike | undefined = browserStorage(),
): void {
  storage?.removeItem(TASK_FEEDBACK_STORAGE_KEY);
}
