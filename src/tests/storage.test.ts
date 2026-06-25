import { describe, expect, it } from "vitest";

import {
  DEFAULT_ANALYSIS_PREFERENCES,
  classifyTaskFeedback,
  clearTaskFeedback,
  createStoredTaskFeedback,
  readAnalysisPreferences,
  readDatasetHistory,
  readTaskFeedback,
  saveAnalysisPreferences,
  saveDatasetHistoryEntry,
  saveTaskFeedback,
} from "../lib/storage";

function input(shelf: number, backroom: number, note = "") {
  return {
    taskId: "task-1",
    actualShelfQty: shelf,
    actualBackroomQty: backroom,
    staffNote: note,
    confirmedAt: "2026-06-25T12:00:00.000Z",
    confirmedBy: "GK",
  };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("task feedback", () => {
  it("confirms an inventory discrepancy when both physical quantities are zero", () => {
    expect(classifyTaskFeedback(input(0, 0), 12)).toEqual({
      status: "CONFIRMED",
      outcome: "CONFIRMED_INVENTORY_DISCREPANCY",
    });
  });

  it("confirms backroom misallocation when shelf is zero and backroom is positive", () => {
    expect(classifyTaskFeedback(input(0, 4), 12)).toEqual({
      status: "CONFIRMED",
      outcome: "CONFIRMED_BACKROOM_MISALLOCATION",
    });
  });

  it("resolves positive shelf counts and recognizes reviewer-marked false alerts", () => {
    expect(classifyTaskFeedback(input(3, 0, "False alert after count"), 12)).toEqual({
      status: "RESOLVED",
      outcome: "FALSE_ALERT",
    });
  });

  it("persists and clears feedback without storing uploaded datasets", () => {
    const storage = memoryStorage();
    const record = createStoredTaskFeedback(input(2, 1), 12);

    saveTaskFeedback(record, storage);
    expect(readTaskFeedback(storage)["task-1"]).toEqual(record);
    clearTaskFeedback(storage);
    expect(readTaskFeedback(storage)).toEqual({});
  });
});

describe("pilot configuration storage", () => {
  it("stores bounded preferences and dataset metadata without raw rows", () => {
    const storage = memoryStorage();
    const preferences = saveAnalysisPreferences(
      {
        minimumRiskScore: 120,
        minimumDailyDemand: -1,
        freshnessWarningHours: 0,
      },
      storage,
    );

    expect(preferences).toEqual({
      minimumRiskScore: 100,
      minimumDailyDemand: 0,
      freshnessWarningHours: 1,
    });
    expect(readAnalysisPreferences(storage)).toEqual(preferences);

    saveDatasetHistoryEntry(
      {
        capturedAt: "2026-06-26T00:00:00.000Z",
        sourceLabel: "Uploaded CSV files",
        inventoryAsOf: "2026-06-25",
        transactionAsOf: "2026-06-25T12:00:00.000Z",
        inventoryRows: 10,
        transactionRows: 20,
        productRows: 3,
      },
      storage,
    );

    expect(readDatasetHistory(storage)).toEqual([
      expect.objectContaining({
        inventoryAsOf: "2026-06-25",
        inventoryRows: 10,
      }),
    ]);
    expect(readAnalysisPreferences()).toEqual(DEFAULT_ANALYSIS_PREFERENCES);
  });
});
