import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { parseCsvText } from "../lib/csvParser";
import { validateUploadedDatasets } from "../lib/dataValidator";
import type {
  InventoryAlert,
  InventoryDailyRecord,
  ProductMaster,
  RecommendedTaskAction,
} from "../lib/types";
import { runInventoryOperationsAgent } from "./inventoryAgent";
import {
  diagnoseRootCause,
  type DiagnosisCode,
} from "./rootCause";
import { recommendTask } from "./taskRecommendation";

const PRIVATE_GROUND_TRUTH_PATH = path.resolve(
  "data/private/ground_truth_events.csv",
);
const TRANSACTIONS_PATH = path.resolve("public/demo/transactions.csv");
const INVENTORY_PATH = path.resolve("public/demo/inventory_daily.csv");
const PRODUCT_MASTER_PATH = path.resolve("public/demo/product_master.csv");
const OUTPUT_PATH = path.resolve("public/demo/evaluation_summary.json");

type GroundTruthEventType =
  | "phantom_inventory"
  | "backroom_misallocation"
  | "receiving_discrepancy"
  | "real_stockout"
  | "no_issue";

interface GroundTruthEvent {
  eventId: string;
  date: string;
  storeId: string;
  skuId: string;
  eventType: GroundTruthEventType;
}

export interface AggregateEvaluationMetrics {
  precisionAt10: number;
  recall: number;
  rootCauseClassificationAccuracy: number;
  meanRiskScoreTrueIssues: number;
  meanRiskScoreNonIssueRecords: number;
  taskRecommendationAccuracy: number;
}

export interface EvaluationSummary {
  generatedAt: string;
  evaluationDataset: {
    injectedEventCount: number;
    trueIssueCount: number;
    nonIssueCount: number;
  };
  metrics: AggregateEvaluationMetrics;
  disclaimer: string;
}

const EXPECTED_DIAGNOSIS: Record<GroundTruthEventType, DiagnosisCode> = {
  phantom_inventory: "LIKELY_INVENTORY_DISCREPANCY",
  backroom_misallocation: "LIKELY_BACKROOM_MISALLOCATION",
  receiving_discrepancy: "LIKELY_RECEIVING_OR_RECORDING_ERROR",
  real_stockout: "STOCKOUT_RISK",
  no_issue: "MONITOR",
};

const EXPECTED_TASK: Record<
  GroundTruthEventType,
  RecommendedTaskAction | null
> = {
  phantom_inventory: "COUNT_SHELF",
  backroom_misallocation: "CHECK_BACKROOM",
  receiving_discrepancy: "REVIEW_RECEIPTS",
  real_stockout: "REORDER_REVIEW",
  no_issue: null,
};

function recordKey(input: {
  date: string;
  storeId: string;
  skuId: string;
}): string {
  return `${input.date}\u0000${input.storeId}\u0000${input.skuId}`;
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function roundMetric(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function readRequiredFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required evaluation file was not found: ${filePath}`);
  }
  return fs.readFileSync(filePath, "utf8");
}

function readGroundTruth(): GroundTruthEvent[] {
  const parsed = parseCsvText(readRequiredFile(PRIVATE_GROUND_TRUTH_PATH));
  if (parsed.issues.length > 0) {
    throw new Error(
      `Ground-truth CSV could not be parsed: ${parsed.issues[0].message}`,
    );
  }

  return parsed.rows.map((row, index) => {
    const eventType = row.eventType as GroundTruthEventType;
    if (!(eventType in EXPECTED_DIAGNOSIS)) {
      throw new Error(
        `Unknown ground-truth event type on row ${index + 2}: ${row.eventType}`,
      );
    }
    return {
      eventId: row.eventId,
      date: row.date,
      storeId: row.storeId,
      skuId: row.skuId,
      eventType,
    };
  });
}

function evaluationAlert(
  event: GroundTruthEvent,
  riskScore: number,
  severity: InventoryAlert["severity"],
): InventoryAlert {
  return {
    alertId: `evaluation:${event.eventId}`,
    storeId: event.storeId,
    skuId: event.skuId,
    detectedAt: `${event.date}T00:00:00.000Z`,
    severity,
    riskScore,
    reason: "Offline synthetic-event evaluation.",
    evidence: [],
    status: "NEW",
  };
}

/**
 * Runs only in local development/evaluation tooling. The private event-level
 * records are never returned or written to public output.
 */
export function generateEvaluationSummary(): EvaluationSummary {
  const groundTruth = readGroundTruth();
  const datasets = {
    transactions: parseCsvText(readRequiredFile(TRANSACTIONS_PATH)),
    inventoryDaily: parseCsvText(readRequiredFile(INVENTORY_PATH)),
    productMaster: parseCsvText(readRequiredFile(PRODUCT_MASTER_PATH)),
  };
  const validation = validateUploadedDatasets(datasets);
  if (
    !validation.transactions.isValid ||
    !validation.inventoryDaily.isValid ||
    !validation.productMaster.isValid
  ) {
    throw new Error("Public demo datasets must pass validation before evaluation.");
  }

  const result = runInventoryOperationsAgent({ datasets });
  if (result.status !== "COMPLETED") {
    throw new Error("Inventory Operations Agent did not complete evaluation.");
  }

  const truthByKey = new Map(
    groundTruth.map((event) => [recordKey(event), event]),
  );
  const trueIssues = groundTruth.filter(
    ({ eventType }) => eventType !== "no_issue",
  );
  const trueIssueKeys = new Set(trueIssues.map(recordKey));
  const topTen = result.alerts.slice(0, 10);
  const precisionAt10 = ratio(
    topTen.filter((alert) =>
      trueIssueKeys.has(
        recordKey({
          date: alert.detectedAt.slice(0, 10),
          storeId: alert.storeId,
          skuId: alert.skuId,
        }),
      ),
    ).length,
    topTen.length,
  );
  const alertKeys = new Set(
    result.alerts.map((alert) =>
      recordKey({
        date: alert.detectedAt.slice(0, 10),
        storeId: alert.storeId,
        skuId: alert.skuId,
      }),
    ),
  );
  const recall = ratio(
    trueIssues.filter((event) => alertKeys.has(recordKey(event))).length,
    trueIssues.length,
  );

  const assessmentByKey = new Map(
    result.assessments.map((assessment) => [
      recordKey(assessment),
      assessment,
    ]),
  );
  const inventoryByKey = new Map<string, InventoryDailyRecord>(
    validation.inventoryDaily.validRows.map((record) => [
      recordKey(record),
      record,
    ]),
  );
  const productBySku = new Map<string, ProductMaster>(
    validation.productMaster.validRows.map((product) => [
      product.skuId,
      product,
    ]),
  );

  let correctDiagnoses = 0;
  let correctTasks = 0;
  const issueRiskScores: number[] = [];
  const nonIssueRiskScores: number[] = [];

  for (const event of groundTruth) {
    const key = recordKey(event);
    const assessment = assessmentByKey.get(key);
    const inventoryRecord = inventoryByKey.get(key);
    const product = productBySku.get(event.skuId);
    if (!assessment || !inventoryRecord || !product) {
      throw new Error(`Evaluation data is incomplete for ${event.eventId}.`);
    }

    if (event.eventType === "no_issue") {
      nonIssueRiskScores.push(assessment.riskScore);
    } else {
      issueRiskScores.push(assessment.riskScore);
    }

    const alert = evaluationAlert(
      event,
      assessment.riskScore,
      assessment.riskBand,
    );
    const diagnosis = diagnoseRootCause({
      alert,
      assessment,
      inventoryRecord,
      product,
    });
    if (diagnosis.rootCause === EXPECTED_DIAGNOSIS[event.eventType]) {
      correctDiagnoses += 1;
    }

    const task = recommendTask(diagnosis, alert);
    if (task?.action === EXPECTED_TASK[event.eventType]) {
      correctTasks += 1;
    } else if (!task && EXPECTED_TASK[event.eventType] === null) {
      correctTasks += 1;
    }
  }

  // Assert privately that every event was joined exactly once; do not expose it.
  if (truthByKey.size !== groundTruth.length) {
    throw new Error("Ground-truth events contain duplicate SKU/store/date keys.");
  }

  const summary: EvaluationSummary = {
    generatedAt: "2026-06-25T00:00:00.000Z",
    evaluationDataset: {
      injectedEventCount: groundTruth.length,
      trueIssueCount: trueIssues.length,
      nonIssueCount: groundTruth.length - trueIssues.length,
    },
    metrics: {
      precisionAt10: roundMetric(precisionAt10),
      recall: roundMetric(recall),
      rootCauseClassificationAccuracy: roundMetric(
        ratio(correctDiagnoses, groundTruth.length),
      ),
      meanRiskScoreTrueIssues: roundMetric(mean(issueRiskScores)),
      meanRiskScoreNonIssueRecords: roundMetric(mean(nonIssueRiskScores)),
      taskRecommendationAccuracy: roundMetric(
        ratio(correctTasks, groundTruth.length),
      ),
    },
    disclaimer:
      "These metrics are measured against synthetic injected events, not real retailer outcomes.",
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}

const invokedPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : "";
if (import.meta.url === invokedPath) {
  const summary = generateEvaluationSummary();
  console.log(`Aggregate evaluation written to ${path.relative(process.cwd(), OUTPUT_PATH)}`);
  console.log(JSON.stringify(summary.metrics, null, 2));
}
