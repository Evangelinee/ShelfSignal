export type ISODateString = string;
export type ISODateTimeString = string;

export type RecommendedTaskAction =
  | "COUNT_SHELF"
  | "CHECK_BACKROOM"
  | "REVIEW_RECEIPTS"
  | "REORDER_REVIEW";

export type TaskStatus =
  | "NEW"
  | "ANALYSED"
  | "AWAITING_COUNT"
  | "CONFIRMED"
  | "RESOLVED";

export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface Transaction {
  invoiceId: string;
  transactionDate: ISODateTimeString;
  skuId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  storeId: string;
}

export interface InventoryDailyRecord {
  date: ISODateString;
  storeId: string;
  skuId: string;
  systemOnHand: number;
  backroomQty: number;
  receivedQty: number;
  transferInQty: number;
  transferOutQty: number;
}

export interface ProductMaster {
  skuId: string;
  productName: string;
  category: string;
  unitPrice: number;
  reorderPoint: number;
  shelfZone: string;
}

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  message: string;
  rowNumber?: number;
  column?: string;
  value?: unknown;
}

export interface RejectedRow {
  rowNumber: number;
  row: Readonly<Record<string, string>>;
  issues: ValidationIssue[];
}

export interface ValidationResult<T = Readonly<Record<string, unknown>>> {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  validRowCount: number;
  rejectedRowCount: number;
  validRows: T[];
  rejectedRows: RejectedRow[];
  preview: T[];
}

export interface InventoryAlert {
  alertId: string;
  storeId: string;
  skuId: string;
  detectedAt: ISODateTimeString;
  severity: AlertSeverity;
  riskScore: number;
  reason: string;
  evidence: string[];
  associationContext?: string[];
  status: TaskStatus;
}

export interface Diagnosis {
  diagnosisId: string;
  alertId: string;
  rootCause: string;
  confidence: number;
  evidence: string[];
  createdAt: ISODateTimeString;
}

export interface RecommendedTask {
  taskId: string;
  alertId: string;
  storeId: string;
  skuId: string;
  action: RecommendedTaskAction;
  status: TaskStatus;
  priority: number;
  rationale: string;
  evidence: string[];
  humanReviewDisclaimer: string;
  createdAt: ISODateTimeString;
  dueAt?: ISODateTimeString;
}

export interface HumanFeedback {
  taskId: string;
  actualShelfQty: number;
  actualBackroomQty: number;
  staffNote: string;
  confirmedAt: ISODateTimeString;
  confirmedBy: string;
}

export interface AssociationRule {
  antecedent: string[];
  consequent: string[];
  support: number;
  confidence: number;
  lift: number;
  basketCount: number;
}

export interface AgentTraceStep {
  stepId: string;
  agent: string;
  status: "COMPLETED" | "FAILED" | "SKIPPED";
  actionName: string;
  durationMs: number;
  resultSummary: string;
  startedAt: ISODateTimeString;
  completedAt: ISODateTimeString;
}

export interface EvaluationMetrics {
  precision: number;
  recall: number;
  f1Score: number;
  accuracy: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
}

export interface AnalysisResult {
  analysisId: string;
  generatedAt: ISODateTimeString;
  alerts: InventoryAlert[];
  diagnoses: Diagnosis[];
  recommendedTasks: RecommendedTask[];
  associationRules: AssociationRule[];
  trace: AgentTraceStep[];
  evaluation: EvaluationMetrics;
}
