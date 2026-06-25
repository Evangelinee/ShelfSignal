import { describe, expect, it } from "vitest";

import {
  calculateInventoryRisk,
  createInventoryAlerts,
} from "../engine/riskScoring";
import type {
  InventoryDailyRecord,
  Transaction,
} from "../lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

function dateAt(dayOffset: number): string {
  return new Date(Date.UTC(2026, 0, 1) + dayOffset * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function transaction(
  dayOffset: number,
  skuId: string,
  quantity: number,
): Transaction {
  return {
    invoiceId: `INV-${skuId}-${dayOffset}`,
    transactionDate: `${dateAt(dayOffset)}T12:00:00.000Z`,
    skuId,
    productName: skuId,
    quantity,
    unitPrice: 1,
    storeId: "Store_A",
  };
}

function inventory(
  dayOffset: number,
  skuId: string,
  systemOnHand: number,
  backroomQty = 0,
): InventoryDailyRecord {
  return {
    date: dateAt(dayOffset),
    storeId: "Store_A",
    skuId,
    systemOnHand,
    backroomQty,
    receivedQty: 0,
    transferInQty: 0,
    transferOutQty: 0,
  };
}

describe("riskScoring", () => {
  it("assigns HIGH risk to positive stock with strong demand and prolonged zero sales", () => {
    const transactions = Array.from({ length: 28 }, (_, day) =>
      transaction(day, "TEA", 5),
    );

    const assessment = calculateInventoryRisk(transactions, [
      inventory(42, "TEA", 20, 10),
    ])[0];

    expect(assessment.systemOnHand).toBeGreaterThan(0);
    expect(assessment.baselineDailySales).toBe(5);
    expect(assessment.daysSinceLastSale).toBeGreaterThan(
      assessment.expectedNoSaleDays,
    );
    expect(assessment.riskBand).toBe("HIGH");
    expect(assessment.riskScore).toBeGreaterThanOrEqual(75);
  });

  it("keeps a low-demand SKU with a short sales gap below high risk", () => {
    const transactions = [
      transaction(20, "SLOW", 0.2),
      transaction(27, "SLOW", 0.2),
    ];

    const assessment = calculateInventoryRisk(transactions, [
      inventory(29, "SLOW", 5),
    ])[0];

    expect(assessment.baselineDailySales).toBeCloseTo(0.2);
    expect(assessment.daysSinceLastSale).toBe(2);
    expect(assessment.riskBand).not.toBe("HIGH");
    expect(assessment.riskScore).toBeLessThan(75);
  });

  it("always clamps risk scores between 0 and 100", () => {
    const transactions = Array.from({ length: 28 }, (_, day) =>
      transaction(day, "SKU-1", 10),
    );
    const inventoryRecords = Array.from({ length: 20 }, (_, index) => ({
      ...inventory(28 + index, "SKU-1", index % 3 === 0 ? 0 : 100),
      backroomQty: index % 2 === 0 ? 200 : 0,
    }));

    const assessments = calculateInventoryRisk(
      transactions,
      inventoryRecords,
    );

    expect(assessments.length).toBeGreaterThan(0);
    for (const assessment of assessments) {
      expect(assessment.riskScore).toBeGreaterThanOrEqual(0);
      expect(assessment.riskScore).toBeLessThanOrEqual(100);
    }
  });

  it("does not classify zero system stock as likely phantom inventory", () => {
    const transactions = Array.from({ length: 28 }, (_, day) =>
      transaction(day, "ZERO-STOCK", 5),
    );
    const assessment = calculateInventoryRisk(transactions, [
      inventory(42, "ZERO-STOCK", 0),
    ])[0];

    expect(assessment.inventoryPresenceScore).toBe(0);
    expect(createInventoryAlerts([assessment])).toHaveLength(0);
    expect(assessment.evidence.join(" ").toLowerCase()).not.toContain(
      "phantom",
    );
  });

  it("provides understandable plain-language alert evidence", () => {
    const transactions = Array.from({ length: 28 }, (_, day) =>
      transaction(day, "SKU-1", 5),
    );
    const assessment = calculateInventoryRisk(transactions, [
      inventory(42, "SKU-1", 18, 6),
    ])[0];
    const alert = createInventoryAlerts([assessment])[0];

    expect(alert).toBeDefined();
    expect(alert.evidence).toEqual(
      expect.arrayContaining([
        "System inventory shows 18 units.",
        expect.stringMatching(/^No sales recorded for \d+ days\.$/),
        expect.stringMatching(
          /^Historical demand averages \d+\.\d units per day\.$/,
        ),
        expect.stringContaining("physical count"),
      ]),
    );
    expect(alert.reason).toContain("staff check");
  });

  it("applies configurable pilot thresholds without changing the score", () => {
    const transactions = Array.from({ length: 28 }, (_, day) =>
      transaction(day, "SKU-1", 5),
    );
    const assessment = calculateInventoryRisk(transactions, [
      inventory(42, "SKU-1", 18, 6),
    ])[0];

    expect(
      createInventoryAlerts([assessment], { minimumRiskScore: 90 }),
    ).toHaveLength(0);
    expect(
      createInventoryAlerts([assessment], { minimumDailyDemand: 6 }),
    ).toHaveLength(0);
    expect(assessment.riskScore).toBeGreaterThanOrEqual(75);
  });
});
