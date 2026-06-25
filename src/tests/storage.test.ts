import { describe, expect, it } from "vitest";

import {
  classifyTaskFeedback,
  clearTaskFeedback,
  createStoredTaskFeedback,
  readTaskFeedback,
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
