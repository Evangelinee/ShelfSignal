import { describe, expect, it } from "vitest";

import type { InventoryRiskAssessment } from "../engine/riskScoring";
import {
  diagnoseRootCause,
  type DiagnosisCode,
  type InventoryDiagnosis,
} from "../engine/rootCause";
import { recommendTask } from "../engine/taskRecommendation";
import type {
  InventoryAlert,
  InventoryDailyRecord,
  ProductMaster,
  RecommendedTaskAction,
} from "../lib/types";

const alert: InventoryAlert = {
  alertId: "alert-1",
  storeId: "Store_A",
  skuId: "SKU-1",
  detectedAt: "2026-01-31T00:00:00.000Z",
  severity: "HIGH",
  riskScore: 80,
  reason: "Likely discrepancy requiring human review.",
  evidence: ["System inventory shows 10 units."],
  status: "NEW",
};

const product: ProductMaster = {
  skuId: "SKU-1",
  productName: "Widget",
  category: "General",
  unitPrice: 5,
  reorderPoint: 5,
  shelfZone: "Zone_A",
};

const inventory: InventoryDailyRecord = {
  date: "2026-01-31",
  storeId: "Store_A",
  skuId: "SKU-1",
  systemOnHand: 10,
  backroomQty: 0,
  receivedQty: 0,
  transferInQty: 0,
  transferOutQty: 0,
};

const assessment: InventoryRiskAssessment = {
  date: inventory.date,
  storeId: inventory.storeId,
  skuId: inventory.skuId,
  systemOnHand: inventory.systemOnHand,
  expectedLedgerOnHand: 10,
  baselineDailySales: 2,
  recentDailySales: 0,
  daysSinceLastSale: 10,
  expectedNoSaleDays: 2,
  zeroSalesAnomaly: 0.6,
  salesDropScore: 1,
  inventoryPresenceScore: 1,
  reconciliationMismatchScore: 0,
  backroomConflictScore: 0,
  riskScore: 80,
  riskBand: "HIGH",
  evidence: [...alert.evidence],
};

function diagnose(overrides: {
  assessment?: Partial<InventoryRiskAssessment>;
  inventory?: Partial<InventoryDailyRecord>;
  product?: Partial<ProductMaster>;
}): InventoryDiagnosis {
  return diagnoseRootCause({
    alert,
    assessment: { ...assessment, ...overrides.assessment },
    inventoryRecord: { ...inventory, ...overrides.inventory },
    product: { ...product, ...overrides.product },
  });
}

const actionableCases: Array<{
  name: string;
  expectedDiagnosis: DiagnosisCode;
  expectedAction: RecommendedTaskAction;
  overrides: Parameters<typeof diagnose>[0];
}> = [
  {
    name: "backroom stock with high risk and zero sales",
    expectedDiagnosis: "LIKELY_BACKROOM_MISALLOCATION",
    expectedAction: "CHECK_BACKROOM",
    overrides: {
      inventory: { systemOnHand: 10, backroomQty: 8 },
      assessment: { riskScore: 80, zeroSalesAnomaly: 0.8 },
    },
  },
  {
    name: "received stock with a strong reconciliation mismatch",
    expectedDiagnosis: "LIKELY_RECEIVING_OR_RECORDING_ERROR",
    expectedAction: "REVIEW_RECEIPTS",
    overrides: {
      inventory: { systemOnHand: 10, receivedQty: 12 },
      assessment: {
        riskScore: 65,
        zeroSalesAnomaly: 0.2,
        reconciliationMismatchScore: 0.7,
      },
    },
  },
  {
    name: "low on-hand stock with meaningful demand",
    expectedDiagnosis: "STOCKOUT_RISK",
    expectedAction: "REORDER_REVIEW",
    overrides: {
      inventory: { systemOnHand: 4 },
      product: { reorderPoint: 5 },
      assessment: { baselineDailySales: 2 },
    },
  },
  {
    name: "high-risk positive stock with no stronger cause",
    expectedDiagnosis: "LIKELY_INVENTORY_DISCREPANCY",
    expectedAction: "COUNT_SHELF",
    overrides: {
      inventory: {
        systemOnHand: 10,
        backroomQty: 0,
        receivedQty: 0,
      },
      assessment: {
        riskScore: 80,
        zeroSalesAnomaly: 0.2,
        reconciliationMismatchScore: 0.1,
      },
    },
  },
];

describe("rootCause and taskRecommendation", () => {
  it.each(actionableCases)(
    "classifies $name and recommends the suitable human action",
    ({ expectedDiagnosis, expectedAction, overrides }) => {
      const diagnosis = diagnose(overrides);
      const task = recommendTask(diagnosis, alert);

      expect(diagnosis.rootCause).toBe(expectedDiagnosis);
      expect(task).not.toBeNull();
      expect(task!.action).toBe(expectedAction);
      expect(task!.status).toBe("AWAITING_COUNT");
      expect(task!.rationale).toMatch(/^Recommended human action:/);
      expect(task!.humanReviewDisclaimer.toLowerCase()).toContain(
        "human review",
      );
    },
  );

  it("never uses prohibited theft language in diagnoses or tasks", () => {
    for (const { overrides } of actionableCases) {
      const diagnosis = diagnose(overrides);
      const task = recommendTask(diagnosis, alert);
      const text = [
        diagnosis.rootCause,
        ...diagnosis.evidence,
        task?.action,
        task?.rationale,
        ...(task?.evidence ?? []),
        task?.humanReviewDisclaimer,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      expect(text).not.toContain("theft");
    }
  });
});
