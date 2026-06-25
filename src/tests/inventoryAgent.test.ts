import { describe, expect, it } from "vitest";

import { parseCsvText } from "../lib/csvParser";
import { runInventoryOperationsAgent } from "../engine/inventoryAgent";

const DAY_MS = 24 * 60 * 60 * 1000;

function dateAt(dayOffset: number): string {
  return new Date(Date.UTC(2026, 0, 1) + dayOffset * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

describe("inventoryAgent", () => {
  it("runs the local workflow in sequence and returns enriched tasks and trace", () => {
    const transactionRows = Array.from({ length: 20 }, (_, day) =>
      [
        `INV-${day}`,
        `${dateAt(day)}T12:00:00.000Z`,
        "SKU-1",
        "Widget",
        "4",
        "5",
        "Store_A",
      ].join(","),
    );
    const datasets = {
      transactions: parseCsvText(
        [
          "invoiceId,transactionDate,skuId,productName,quantity,unitPrice,storeId",
          ...transactionRows,
        ].join("\n"),
      ),
      inventoryDaily: parseCsvText(
        [
          "date,storeId,skuId,systemOnHand,backroomQty,receivedQty,transferInQty,transferOutQty",
          `${dateAt(30)},Store_A,SKU-1,10,4,0,0,0`,
        ].join("\n"),
      ),
      productMaster: parseCsvText(
        [
          "skuId,productName,category,unitPrice,reorderPoint,shelfZone",
          "SKU-1,Widget,General,5,5,Zone_A",
          "SKU-2,Companion,General,3,4,Zone_B",
        ].join("\n"),
      ),
    };
    let time = 0;

    const result = runInventoryOperationsAgent(
      {
        datasets,
        associationRules: [
          {
            antecedent: ["SKU-1"],
            consequent: ["SKU-2"],
            support: 0.2,
            confidence: 0.7,
            lift: 1.3,
            basketCount: 20,
          },
        ],
      },
      {
        now: () => new Date("2026-06-25T00:00:00.000Z"),
        timer: () => time++,
      },
    );

    expect(result.status).toBe("COMPLETED");
    expect(result.alerts).toHaveLength(1);
    expect(result.diagnoses[0].rootCause).toBe(
      "LIKELY_BACKROOM_MISALLOCATION",
    );
    expect(result.alerts[0].associationContext).toEqual([
      "Customers frequently purchase this item with the following products.",
      "SKU-2 (support 20.0%, confidence 70%, lift 1.30).",
      "Consider checking related high-demand products during the same shelf review.",
    ]);
    expect(result.recommendedTasks).toHaveLength(1);
    expect(result.recommendedTasks[0].action).toBe("CHECK_BACKROOM");
    expect(result.trace.map(({ actionName }) => actionName)).toEqual([
      "VALIDATE_DATASET",
      "GENERATE_RISK_ALERTS",
      "DIAGNOSE_LIKELY_CAUSE",
      "ENRICH_ASSOCIATION_CONTEXT",
      "RECOMMEND_HUMAN_ACTION",
    ]);
    expect(result.trace.every(({ status }) => status === "COMPLETED")).toBe(
      true,
    );
    expect(result.trace.every(({ durationMs }) => durationMs === 1)).toBe(true);
  });
});
