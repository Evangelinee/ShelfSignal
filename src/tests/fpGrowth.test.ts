import { describe, expect, it } from "vitest";

import {
  getAssociationContextForSku,
  runFPGrowth,
  transactionsToBaskets,
} from "../engine/fpGrowth";
import type { Transaction } from "../lib/types";

function transaction(invoiceId: string, skuId: string): Transaction {
  return {
    invoiceId,
    transactionDate: "2026-01-01T00:00:00.000Z",
    skuId,
    productName: skuId,
    quantity: 1,
    unitPrice: 1,
    storeId: "Store_A",
  };
}

const transactions: Transaction[] = [
  transaction("1", "Tea"),
  transaction("1", "Biscuits"),
  transaction("2", "Tea"),
  transaction("2", "Biscuits"),
  transaction("3", "Tea"),
  transaction("3", "Biscuits"),
  transaction("3", "Sugar"),
  transaction("4", "Tea"),
  transaction("4", "Sugar"),
  transaction("5", "Sugar"),
  transaction("6", "Sugar"),
];

describe("fpGrowth", () => {
  it("groups Tea, Biscuits, and Sugar into invoice baskets", () => {
    const baskets = transactionsToBaskets([
      ...transactions,
      transaction("1", "Tea"),
    ]);

    expect(baskets).toHaveLength(6);
    expect(baskets[0]).toEqual(["Biscuits", "Tea"]);
    expect(baskets[2]).toEqual(["Biscuits", "Sugar", "Tea"]);
  });

  it("discovers Tea to Biscuits under reasonable thresholds", () => {
    const result = runFPGrowth(transactions, {
      minSupport: 0.3,
      minConfidence: 0.7,
      minLift: 1.1,
    });
    const teaToBiscuits = result.rules.find(
      (rule) =>
        rule.antecedent.length === 1 &&
        rule.antecedent[0] === "Tea" &&
        rule.consequent.length === 1 &&
        rule.consequent[0] === "Biscuits",
    );

    expect(result.basketCount).toBe(6);
    expect(teaToBiscuits).toBeDefined();
    expect(teaToBiscuits!.support).toBeCloseTo(0.5);
    expect(teaToBiscuits!.confidence).toBeCloseTo(0.75);
    expect(teaToBiscuits!.lift).toBeCloseTo(1.5);
  });

  it("keeps support, confidence, and lift within valid ranges", () => {
    const result = runFPGrowth(transactions, {
      minSupport: 0.2,
      minConfidence: 0,
      minLift: 0,
    });

    expect(result.rules.length).toBeGreaterThan(0);
    for (const rule of result.rules) {
      expect(rule.support).toBeGreaterThan(0);
      expect(rule.support).toBeLessThanOrEqual(1);
      expect(rule.confidence).toBeGreaterThanOrEqual(0);
      expect(rule.confidence).toBeLessThanOrEqual(1);
      expect(rule.lift).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(rule.lift)).toBe(true);
    }
  });

  it("returns no rules for impossibly strict thresholds", () => {
    const result = runFPGrowth(transactions, {
      minSupport: 1,
      minConfidence: 1,
      minLift: 100,
    });

    expect(result.rules).toHaveLength(0);
  });

  it("uses association wording that does not claim causation", () => {
    const result = runFPGrowth(transactions, {
      minSupport: 0.3,
      minConfidence: 0.7,
      minLift: 1.1,
    });
    const context = getAssociationContextForSku("Tea", result.rules);
    const explanation =
      `${context.explanation} ${context.recommendation}`.toLowerCase();

    expect(context.relatedProducts.map(({ skuId }) => skuId)).toContain(
      "Biscuits",
    );
    expect(explanation).not.toContain("cause");
    expect(explanation).not.toContain("because");
    expect(explanation).toContain("frequently purchase");
  });
});
