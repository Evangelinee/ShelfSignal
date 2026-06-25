import type {
  InventoryAlert,
  RecommendedTask,
  RecommendedTaskAction,
} from "../lib/types";
import type {
  DiagnosisCode,
  InventoryDiagnosis,
} from "./rootCause";

const HUMAN_REVIEW_DISCLAIMER =
  "This recommendation requires human review and confirmation. No inventory correction or reorder has been performed.";

const ACTION_BY_DIAGNOSIS: Partial<
  Record<DiagnosisCode, RecommendedTaskAction>
> = {
  LIKELY_BACKROOM_MISALLOCATION: "CHECK_BACKROOM",
  LIKELY_RECEIVING_OR_RECORDING_ERROR: "REVIEW_RECEIPTS",
  LIKELY_INVENTORY_DISCREPANCY: "COUNT_SHELF",
  STOCKOUT_RISK: "REORDER_REVIEW",
};

const RATIONALE_BY_ACTION: Record<RecommendedTaskAction, string> = {
  COUNT_SHELF:
    "Recommended human action: Count the shelf and confirm physical availability.",
  CHECK_BACKROOM:
    "Recommended human action: Check the backroom and confirm whether units need to be moved to the sales floor.",
  REVIEW_RECEIPTS:
    "Recommended human action: Review receiving records and confirm the recorded inventory movement.",
  REORDER_REVIEW:
    "Recommended human action: Review demand, current stock, and the reorder point before deciding whether to reorder.",
};

function priorityFor(alert: InventoryAlert): number {
  if (alert.riskScore >= 75) return 1;
  if (alert.riskScore >= 50) return 2;
  return 3;
}

export function recommendTask(
  diagnosis: InventoryDiagnosis,
  alert: InventoryAlert,
): RecommendedTask | null {
  const action = ACTION_BY_DIAGNOSIS[diagnosis.rootCause];
  if (!action) return null;

  return {
    taskId: `task:${alert.alertId}`,
    alertId: alert.alertId,
    storeId: alert.storeId,
    skuId: alert.skuId,
    action,
    status: "AWAITING_COUNT",
    priority: priorityFor(alert),
    rationale: RATIONALE_BY_ACTION[action],
    evidence: [...alert.evidence, ...diagnosis.evidence],
    humanReviewDisclaimer: HUMAN_REVIEW_DISCLAIMER,
    createdAt: alert.detectedAt,
  };
}

export function recommendTasks(
  diagnoses: readonly InventoryDiagnosis[],
  alerts: readonly InventoryAlert[],
): RecommendedTask[] {
  const alertById = new Map(alerts.map((alert) => [alert.alertId, alert]));

  return diagnoses.flatMap((diagnosis) => {
    const alert = alertById.get(diagnosis.alertId);
    if (!alert) {
      throw new Error(
        `Cannot recommend a task for ${diagnosis.diagnosisId}: alert is missing.`,
      );
    }
    const task = recommendTask(diagnosis, alert);
    return task ? [task] : [];
  });
}
