import { describe, expect, it } from "vitest";

import { parseCsvText } from "../lib/csvParser";
import { validateParsedCsv } from "../lib/dataValidator";

const knownSkuIds = new Set(["SKU-1", "SKU-2"]);
const transactionHeader =
  "invoiceId,transactionDate,skuId,productName,quantity,unitPrice,storeId";
const inventoryHeader =
  "date,storeId,skuId,systemOnHand,backroomQty,receivedQty,transferInQty,transferOutQty";

describe("dataValidator", () => {
  it("passes valid transaction and inventory records", () => {
    const transactions = validateParsedCsv(
      "transactions",
      parseCsvText(
        [
          transactionHeader,
          "INV-1,2026-01-01T10:30:00.000Z,SKU-1,Widget,2,3.5,Store_A",
        ].join("\n"),
      ),
      { knownSkuIds },
    );
    const inventory = validateParsedCsv(
      "inventory_daily",
      parseCsvText(
        [
          inventoryHeader,
          "2026-01-01,Store_A,SKU-1,10,2,0,0,0",
        ].join("\n"),
      ),
      { knownSkuIds },
    );

    expect(transactions.isValid).toBe(true);
    expect(transactions.validRows[0].quantity).toBe(2);
    expect(inventory.isValid).toBe(true);
    expect(inventory.validRows[0].systemOnHand).toBe(10);
  });

  it("fails when required columns are missing", () => {
    const result = validateParsedCsv(
      "transactions",
      parseCsvText(
        ["invoiceId,transactionDate,skuId", "INV-1,2026-01-01,SKU-1"].join(
          "\n",
        ),
      ),
      { knownSkuIds },
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "MISSING_COLUMNS" }),
      ]),
    );
  });

  it.each([
    [
      "transactions",
      transactionHeader,
      "INV-1,2026-02-31T10:30:00.000Z,SKU-1,Widget,1,3.5,Store_A",
      "transactionDate",
    ],
    [
      "inventory_daily",
      inventoryHeader,
      "2026-02-31,Store_A,SKU-1,10,2,0,0,0",
      "date",
    ],
  ] as const)(
    "fails invalid dates in %s",
    (datasetType, header, row, column) => {
      const result = validateParsedCsv(
        datasetType,
        parseCsvText([header, row].join("\n")),
        { knownSkuIds },
      );

      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "INVALID_DATE",
            rowNumber: 2,
            column,
          }),
        ]),
      );
    },
  );

  it("fails negative system inventory", () => {
    const result = validateParsedCsv(
      "inventory_daily",
      parseCsvText(
        [
          inventoryHeader,
          "2026-01-01,Store_A,SKU-1,-1,0,0,0,0",
        ].join("\n"),
      ),
      { knownSkuIds },
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "NEGATIVE_SYSTEM_ON_HAND",
          column: "systemOnHand",
        }),
      ]),
    );
  });

  it("fails duplicate date, store, and SKU inventory records", () => {
    const result = validateParsedCsv(
      "inventory_daily",
      parseCsvText(
        [
          inventoryHeader,
          "2026-01-01,Store_A,SKU-1,10,2,0,0,0",
          "2026-01-01,Store_A,SKU-1,9,1,0,0,0",
        ].join("\n"),
      ),
      { knownSkuIds },
    );

    expect(result.isValid).toBe(false);
    expect(result.validRowCount).toBe(1);
    expect(result.rejectedRowCount).toBe(1);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DUPLICATE_INVENTORY_RECORD",
          rowNumber: 3,
        }),
      ]),
    );
  });

  it("fails non-numeric transaction quantities", () => {
    const result = validateParsedCsv(
      "transactions",
      parseCsvText(
        [
          transactionHeader,
          "INV-1,2026-01-01T10:30:00.000Z,SKU-1,Widget,not-a-number,3.5,Store_A",
        ].join("\n"),
      ),
      { knownSkuIds },
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "NON_NUMERIC_VALUE",
          column: "quantity",
        }),
      ]),
    );
  });

  it("treats unknown SKU references as errors under current product-master rules", () => {
    const result = validateParsedCsv(
      "inventory_daily",
      parseCsvText(
        [
          inventoryHeader,
          "2026-01-01,Store_A,UNKNOWN,10,0,0,0,0",
        ].join("\n"),
      ),
      { knownSkuIds },
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: "error",
          code: "UNKNOWN_SKU",
          column: "skuId",
        }),
      ]),
    );
  });
});
