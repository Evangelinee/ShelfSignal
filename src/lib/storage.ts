import type { HumanFeedback, TaskStatus } from "./types";

export const TASK_FEEDBACK_STORAGE_KEY = "shelfsignal:task-feedback:v1";
export const TASK_FEEDBACK_NOTICE =
  "Demo task feedback is stored only in this browser. Clearing browser data removes it.";
export const DATASET_HISTORY_STORAGE_KEY = "shelfsignal:dataset-history:v1";
export const ANALYSIS_PREFERENCES_STORAGE_KEY =
  "shelfsignal:analysis-preferences:v1";

export interface DatasetHistoryEntry {
  capturedAt: string;
  sourceLabel: string;
  inventoryAsOf: string;
  transactionAsOf: string;
  inventoryRows: number;
  transactionRows: number;
  productRows: number;
}

export interface AnalysisPreferences {
  minimumRiskScore: number;
  minimumDailyDemand: number;
  freshnessWarningHours: number;
}

export const DEFAULT_ANALYSIS_PREFERENCES: Readonly<AnalysisPreferences> = {
  minimumRiskScore: 50,
  minimumDailyDemand: 0.1,
  freshnessWarningHours: 24,
};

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

export function readDatasetHistory(
  storage: StorageLike | undefined = browserStorage(),
): DatasetHistoryEntry[] {
  if (!storage) return [];
  try {
    const value = storage.getItem(DATASET_HISTORY_STORAGE_KEY);
    return value ? (JSON.parse(value) as DatasetHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveDatasetHistoryEntry(
  entry: DatasetHistoryEntry,
  storage: StorageLike | undefined = browserStorage(),
): DatasetHistoryEntry[] {
  if (!storage) return [];
  const history = [entry, ...readDatasetHistory(storage)].slice(0, 10);
  storage.setItem(DATASET_HISTORY_STORAGE_KEY, JSON.stringify(history));
  return history;
}

export function readAnalysisPreferences(
  storage: StorageLike | undefined = browserStorage(),
): AnalysisPreferences {
  if (!storage) return { ...DEFAULT_ANALYSIS_PREFERENCES };
  try {
    const value = storage.getItem(ANALYSIS_PREFERENCES_STORAGE_KEY);
    return value
      ? { ...DEFAULT_ANALYSIS_PREFERENCES, ...(JSON.parse(value) as Partial<AnalysisPreferences>) }
      : { ...DEFAULT_ANALYSIS_PREFERENCES };
  } catch {
    return { ...DEFAULT_ANALYSIS_PREFERENCES };
  }
}

export function saveAnalysisPreferences(
  preferences: AnalysisPreferences,
  storage: StorageLike | undefined = browserStorage(),
): AnalysisPreferences {
  const validated = {
    minimumRiskScore: Math.min(100, Math.max(0, preferences.minimumRiskScore)),
    minimumDailyDemand: Math.max(0, preferences.minimumDailyDemand),
    freshnessWarningHours: Math.max(1, preferences.freshnessWarningHours),
  };
  storage?.setItem(ANALYSIS_PREFERENCES_STORAGE_KEY, JSON.stringify(validated));
  return validated;
}
