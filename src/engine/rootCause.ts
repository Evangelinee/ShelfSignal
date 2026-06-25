import type {
  Diagnosis,
  InventoryAlert,
  InventoryDailyRecord,
  ProductMaster,
} from "../lib/types";
import type { InventoryRiskAssessment } from "./riskScoring";

export type DiagnosisCode =
  | "STOCKOUT_RISK"
  | "LIKELY_BACKROOM_MISALLOCATION"
  | "LIKELY_RECEIVING_OR_RECORDING_ERROR"
  | "LIKELY_INVENTORY_DISCREPANCY"
  | "MONITOR";

export interface RootCauseInput {
  alert: InventoryAlert;
  assessment: InventoryRiskAssessment;
  inventoryRecord: InventoryDailyRecord;
  product: ProductMaster;
}

export interface InventoryDiagnosis extends Diagnosis {
  rootCause: DiagnosisCode;
}

const MEANINGFUL_BASELINE = 0.1;
const HIGH_ZERO_SALES_ANOMALY = 0.5;

function diagnosis(
  input: RootCauseInput,
  rootCause: DiagnosisCode,
  confidence: number,
  evidence: string[],
): InventoryDiagnosis {
  return {
    diagnosisId: `diagnosis:${input.alert.alertId}`,
    alertId: input.alert.alertId,
    rootCause,
    confidence,
    evidence,
    createdAt: input.alert.detectedAt,
  };
}

/**
 * Applies diagnosis rules in documented order. The result is a likely cause
 * for human review, never a claim that physical shelf state has been observed.
 */
export function diagnoseRootCause(
  input: RootCauseInput,
): InventoryDiagnosis {
  const { assessment, inventoryRecord, product } = input;

  if (
    inventoryRecord.systemOnHand <= product.reorderPoint &&
    assessment.baselineDailySales >= MEANINGFUL_BASELINE
  ) {
    return diagnosis(input, "STOCKOUT_RISK", 0.85, [
      `System inventory is ${inventoryRecord.systemOnHand} units against a reorder point of ${product.reorderPoint}.`,
      `Historical demand averages ${assessment.baselineDailySales.toFixed(1)} units per day.`,
      "A human should review replenishment needs before any reorder decision is made.",
    ]);
  }

  if (
    inventoryRecord.systemOnHand > 0 &&
    inventoryRecord.backroomQty > 0 &&
    assessment.riskScore >= 50 &&
    assessment.zeroSalesAnomaly >= HIGH_ZERO_SALES_ANOMALY
  ) {
    return diagnosis(input, "LIKELY_BACKROOM_MISALLOCATION", 0.8, [
      `The system records ${inventoryRecord.systemOnHand} units on hand, including ${inventoryRecord.backroomQty} backroom units.`,
      `The zero-sales anomaly score is ${assessment.zeroSalesAnomaly.toFixed(2)}.`,
      "Shelf availability remains unconfirmed until staff check the sales floor and backroom.",
    ]);
  }

  if (
    inventoryRecord.receivedQty > 0 &&
    assessment.reconciliationMismatchScore >= 0.35
  ) {
    return diagnosis(input, "LIKELY_RECEIVING_OR_RECORDING_ERROR", 0.8, [
      `${inventoryRecord.receivedQty} received units were recorded for this date.`,
      `The reconciliation mismatch score is ${assessment.reconciliationMismatchScore.toFixed(2)}.`,
      "Receiving documents and inventory entries should be reviewed by staff.",
    ]);
  }

  if (
    inventoryRecord.systemOnHand > 0 &&
    assessment.riskScore >= 75
  ) {
    return diagnosis(input, "LIKELY_INVENTORY_DISCREPANCY", 0.7, [
      `The explainable inventory risk score is ${assessment.riskScore}.`,
      `System inventory shows ${inventoryRecord.systemOnHand} units.`,
      "A physical count is required before concluding that inventory is missing.",
    ]);
  }

  return diagnosis(input, "MONITOR", 0.5, [
    `The current inventory risk score is ${assessment.riskScore}.`,
    "Current signals do not justify a stronger diagnosis; continue monitoring.",
  ]);
}

export function diagnoseAlerts(
  alerts: readonly InventoryAlert[],
  assessments: readonly InventoryRiskAssessment[],
  inventoryRecords: readonly InventoryDailyRecord[],
  products: readonly ProductMaster[],
): InventoryDiagnosis[] {
  const assessmentByKey = new Map(
    assessments.map((assessment) => [
      `${assessment.date}\u0000${assessment.storeId}\u0000${assessment.skuId}`,
      assessment,
    ]),
  );
  const inventoryByKey = new Map(
    inventoryRecords.map((record) => [
      `${record.date}\u0000${record.storeId}\u0000${record.skuId}`,
      record,
    ]),
  );
  const productBySku = new Map(products.map((product) => [product.skuId, product]));

  return alerts.map((alert) => {
    const date = alert.detectedAt.slice(0, 10);
    const key = `${date}\u0000${alert.storeId}\u0000${alert.skuId}`;
    const assessment = assessmentByKey.get(key);
    const inventoryRecord = inventoryByKey.get(key);
    const product = productBySku.get(alert.skuId);

    if (!assessment || !inventoryRecord || !product) {
      throw new Error(
        `Cannot diagnose alert ${alert.alertId}: matching assessment, inventory record, or product is missing.`,
      );
    }

    return diagnoseRootCause({
      alert,
      assessment,
      inventoryRecord,
      product,
    });
  });
}
