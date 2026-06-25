import type { ParsedCsv } from "../lib/csvParser";
import {
  validateUploadedDatasets,
  type UploadedDatasetValidation,
} from "../lib/dataValidator";
import type {
  AgentTraceStep,
  AssociationRule,
  InventoryAlert,
  RecommendedTask,
} from "../lib/types";
import {
  calculateInventoryRisk,
  createInventoryAlerts,
  type InventoryRiskAssessment,
} from "./riskScoring";
import {
  diagnoseAlerts,
  type InventoryDiagnosis,
} from "./rootCause";
import { recommendTasks } from "./taskRecommendation";
import { getAssociationContextForSku } from "./fpGrowth";

export type InventoryAgentStatus = "COMPLETED" | "VALIDATION_FAILED";

export interface InventoryAgentInput {
  datasets: {
    transactions: ParsedCsv;
    inventoryDaily: ParsedCsv;
    productMaster: ParsedCsv;
  };
  associationRules?: readonly AssociationRule[];
  alertThresholds?: {
    minimumRiskScore?: number;
    minimumDailyDemand?: number;
  };
}

export interface InventoryAgentOptions {
  now?: () => Date;
  timer?: () => number;
}

export interface InventoryAgentResult {
  status: InventoryAgentStatus;
  validation: UploadedDatasetValidation;
  assessments: InventoryRiskAssessment[];
  alerts: InventoryAlert[];
  diagnoses: InventoryDiagnosis[];
  recommendedTasks: RecommendedTask[];
  trace: AgentTraceStep[];
}

export function enrichAlertsWithAssociationContext(
  alerts: readonly InventoryAlert[],
  associationRules: readonly AssociationRule[],
): InventoryAlert[] {
  return alerts.map((alert) => {
    const context = getAssociationContextForSku(
      alert.skuId,
      associationRules,
    );
    const associationContext =
      context.relatedProducts.length === 0
        ? []
        : [
            context.explanation,
            ...context.relatedProducts.map(
              (product) =>
                `${product.skuId} (support ${(product.support * 100).toFixed(1)}%, confidence ${(product.confidence * 100).toFixed(0)}%, lift ${product.lift.toFixed(2)}).`,
            ),
            context.recommendation,
          ];
    return {
      ...alert,
      associationContext,
      evidence: [...alert.evidence, ...associationContext],
    };
  });
}

export function runInventoryOperationsAgent(
  input: InventoryAgentInput,
  options: InventoryAgentOptions = {},
): InventoryAgentResult {
  const now = options.now ?? (() => new Date());
  const timer =
    options.timer ??
    (() =>
      typeof performance !== "undefined" ? performance.now() : Date.now());
  const trace: AgentTraceStep[] = [];
  let stepNumber = 0;

  const runStep = <T>(
    actionName: string,
    action: () => T,
    summarize: (result: T) => string,
  ): T => {
    stepNumber += 1;
    const startedAt = now().toISOString();
    const started = timer();
    try {
      const result = action();
      const durationMs = Math.max(0, Math.round((timer() - started) * 100) / 100);
      trace.push({
        stepId: `inventory-agent-step-${stepNumber}`,
        agent: "InventoryOperationsAgent",
        status: "COMPLETED",
        actionName,
        durationMs,
        resultSummary: summarize(result),
        startedAt,
        completedAt: now().toISOString(),
      });
      return result;
    } catch (error) {
      const durationMs = Math.max(0, Math.round((timer() - started) * 100) / 100);
      trace.push({
        stepId: `inventory-agent-step-${stepNumber}`,
        agent: "InventoryOperationsAgent",
        status: "FAILED",
        actionName,
        durationMs,
        resultSummary:
          error instanceof Error ? error.message : "Unknown local analysis error.",
        startedAt,
        completedAt: now().toISOString(),
      });
      throw error;
    }
  };

  const validation = runStep(
    "VALIDATE_DATASET",
    () => validateUploadedDatasets(input.datasets),
    (result) =>
      `${result.transactions.validRowCount} transactions, ${result.inventoryDaily.validRowCount} inventory records, and ${result.productMaster.validRowCount} products passed validation; ${
        result.transactions.errors.length +
        result.inventoryDaily.errors.length +
        result.productMaster.errors.length
      } errors found.`,
  );

  const validationFailed =
    !validation.transactions.isValid ||
    !validation.inventoryDaily.isValid ||
    !validation.productMaster.isValid;

  if (validationFailed) {
    for (const actionName of [
      "GENERATE_RISK_ALERTS",
      "DIAGNOSE_LIKELY_CAUSE",
      "ENRICH_ASSOCIATION_CONTEXT",
      "RECOMMEND_HUMAN_ACTION",
    ]) {
      stepNumber += 1;
      const timestamp = now().toISOString();
      trace.push({
        stepId: `inventory-agent-step-${stepNumber}`,
        agent: "InventoryOperationsAgent",
        status: "SKIPPED",
        actionName,
        durationMs: 0,
        resultSummary: "Skipped because dataset validation failed.",
        startedAt: timestamp,
        completedAt: timestamp,
      });
    }
    return {
      status: "VALIDATION_FAILED",
      validation,
      assessments: [],
      alerts: [],
      diagnoses: [],
      recommendedTasks: [],
      trace,
    };
  }

  const riskResult = runStep(
    "GENERATE_RISK_ALERTS",
    () => {
      const assessments = calculateInventoryRisk(
        validation.transactions.validRows,
        validation.inventoryDaily.validRows,
      );
      return {
        assessments,
        alerts: createInventoryAlerts(assessments, input.alertThresholds),
      };
    },
    (result) =>
      `Scored ${result.assessments.length} inventory snapshots and generated ${result.alerts.length} risk alerts.`,
  );

  const diagnoses = runStep(
    "DIAGNOSE_LIKELY_CAUSE",
    () =>
      diagnoseAlerts(
        riskResult.alerts,
        riskResult.assessments,
        validation.inventoryDaily.validRows,
        validation.productMaster.validRows,
      ),
    (result) => `Generated ${result.length} deterministic diagnoses.`,
  );

  const alerts = runStep(
    "ENRICH_ASSOCIATION_CONTEXT",
    () =>
      enrichAlertsWithAssociationContext(
        riskResult.alerts,
        input.associationRules ?? [],
      ),
    (result) =>
      `Enriched ${result.length} alerts with local association-rule context.`,
  );

  const recommendedTasks = runStep(
    "RECOMMEND_HUMAN_ACTION",
    () => recommendTasks(diagnoses, alerts),
    (result) => `Created ${result.length} human-review tasks.`,
  );

  return {
    status: "COMPLETED",
    validation,
    assessments: riskResult.assessments,
    alerts,
    diagnoses,
    recommendedTasks,
    trace,
  };
}
