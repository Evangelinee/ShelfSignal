import { describe, expect, it } from "vitest";

import { generateEvaluationSummary } from "../engine/evaluation";

describe("evaluation", () => {
  it(
    "writes aggregate metrics without exposing hidden events",
    () => {
      const summary = generateEvaluationSummary();
      const serialized = JSON.stringify(summary);

      expect(summary.evaluationDataset.injectedEventCount).toBe(40);
      expect(summary.evaluationDataset.trueIssueCount).toBe(32);
      expect(summary.evaluationDataset.nonIssueCount).toBe(8);
      expect(summary.metrics.precisionAt10).toBeGreaterThanOrEqual(0);
      expect(summary.metrics.precisionAt10).toBeLessThanOrEqual(1);
      expect(summary.metrics.recall).toBeGreaterThanOrEqual(0);
      expect(summary.metrics.recall).toBeLessThanOrEqual(1);
      expect(serialized).not.toContain("eventId");
      expect(serialized).not.toContain("actualShelfQty");
      expect(serialized).not.toContain("phantom_inventory");
    },
    15_000,
  );
});
