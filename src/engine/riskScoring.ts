import type {
  InventoryAlert,
  InventoryDailyRecord,
  Transaction,
} from "../lib/types";

export type RiskBand = "LOW" | "MEDIUM" | "HIGH";

export interface InventoryRiskAssessment {
  date: string;
  storeId: string;
  skuId: string;
  systemOnHand: number;
  expectedLedgerOnHand: number;
  baselineDailySales: number;
  recentDailySales: number;
  daysSinceLastSale: number;
  expectedNoSaleDays: number;
  zeroSalesAnomaly: number;
  salesDropScore: number;
  inventoryPresenceScore: number;
  reconciliationMismatchScore: number;
  backroomConflictScore: number;
  riskScore: number;
  riskBand: RiskBand;
  evidence: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BASELINE_WINDOW_DAYS = 28;
const RECENT_WINDOW_DAYS = 7;
export interface AlertThresholdSettings {
  minimumRiskScore: number;
  minimumDailyDemand: number;
}

export const DEFAULT_ALERT_THRESHOLD_SETTINGS: Readonly<AlertThresholdSettings> = {
  minimumRiskScore: 50,
  minimumDailyDemand: 0.1,
};

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function dateToEpochDay(date: string): number {
  const parsed = Date.parse(`${date.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid ISO date: ${date}`);
  }
  return Math.floor(parsed / DAY_MS);
}

function epochDayToDate(epochDay: number): string {
  return new Date(epochDay * DAY_MS).toISOString().slice(0, 10);
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function roundTo(value: number, decimalPlaces: number): number {
  const multiplier = 10 ** decimalPlaces;
  return Math.round(value * multiplier) / multiplier;
}

function salesKey(date: string, storeId: string, skuId: string): string {
  return `${date}\u0000${storeId}\u0000${skuId}`;
}

function skuStoreKey(storeId: string, skuId: string): string {
  return `${storeId}\u0000${skuId}`;
}

function riskBandFor(score: number): RiskBand {
  if (score >= 75) return "HIGH";
  if (score >= 50) return "MEDIUM";
  return "LOW";
}

function buildEvidence(input: {
  systemOnHand: number;
  daysSinceLastSale: number;
  baselineDailySales: number;
  expectedLedgerOnHand: number;
  backroomQty: number;
}): string[] {
  const ledgerDifference = Math.abs(
    input.systemOnHand - input.expectedLedgerOnHand,
  );
  const evidence = [
    `System inventory shows ${input.systemOnHand} units.`,
    `No sales recorded for ${input.daysSinceLastSale} days.`,
    `Historical demand averages ${input.baselineDailySales.toFixed(1)} units per day.`,
  ];

  if (ledgerDifference > 0) {
    evidence.push(
      `Expected ledger quantity differs from reported quantity by ${roundTo(ledgerDifference, 2)} units.`,
    );
  }
  if (input.backroomQty > 0) {
    evidence.push(
      `The system records ${input.backroomQty} units in the backroom.`,
    );
  }

  evidence.push(
    "Shelf availability is unconfirmed until a staff member completes a physical count.",
  );
  return evidence;
}

/**
 * Scores every supplied inventory snapshot. Sales windows use calendar days:
 * baseline is the preceding 28 days and recent demand is the preceding 7 days.
 *
 * backroomConflictScore is conservative: it is the reported backroom share of
 * system stock, weighted by the zero-sales anomaly. It never represents an
 * observed empty shelf.
 */
export function calculateInventoryRisk(
  transactions: readonly Transaction[],
  inventoryRecords: readonly InventoryDailyRecord[],
): InventoryRiskAssessment[] {
  const dailySales = new Map<string, number>();
  const positiveSaleDays = new Map<string, number[]>();

  for (const transaction of transactions) {
    if (!Number.isFinite(transaction.quantity) || transaction.quantity <= 0) {
      continue;
    }
    const date = transaction.transactionDate.slice(0, 10);
    const key = salesKey(date, transaction.storeId, transaction.skuId);
    dailySales.set(key, (dailySales.get(key) ?? 0) + transaction.quantity);
  }

  for (const [key, quantity] of dailySales) {
    if (quantity <= 0) continue;
    const [date, storeId, skuId] = key.split("\u0000");
    const groupKey = skuStoreKey(storeId, skuId);
    const days = positiveSaleDays.get(groupKey) ?? [];
    days.push(dateToEpochDay(date));
    positiveSaleDays.set(groupKey, days);
  }
  for (const days of positiveSaleDays.values()) {
    days.sort((left, right) => left - right);
  }

  const inventoryBySkuStore = new Map<string, InventoryDailyRecord[]>();
  for (const record of inventoryRecords) {
    const key = skuStoreKey(record.storeId, record.skuId);
    const records = inventoryBySkuStore.get(key) ?? [];
    records.push(record);
    inventoryBySkuStore.set(key, records);
  }

  const assessments: InventoryRiskAssessment[] = [];

  for (const [groupKey, records] of inventoryBySkuStore) {
    records.sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.storeId.localeCompare(right.storeId) ||
        left.skuId.localeCompare(right.skuId),
    );
    const saleDays = positiveSaleDays.get(groupKey) ?? [];
    let previousRecord: InventoryDailyRecord | undefined;

    for (const record of records) {
      const currentDay = dateToEpochDay(record.date);
      const salesForDay = (epochDay: number): number =>
        dailySales.get(
          salesKey(
            epochDayToDate(epochDay),
            record.storeId,
            record.skuId,
          ),
        ) ?? 0;

      const baselinePositiveDays: number[] = [];
      for (
        let day = currentDay - BASELINE_WINDOW_DAYS;
        day < currentDay;
        day += 1
      ) {
        const quantity = salesForDay(day);
        if (quantity > 0) baselinePositiveDays.push(quantity);
      }

      const recentDays: number[] = [];
      for (
        let day = currentDay - RECENT_WINDOW_DAYS;
        day < currentDay;
        day += 1
      ) {
        recentDays.push(salesForDay(day));
      }

      const baselineDailySales = mean(baselinePositiveDays);
      const recentDailySales = mean(recentDays);
      let lastSaleDay: number | undefined;
      for (let index = saleDays.length - 1; index >= 0; index -= 1) {
        if (saleDays[index] <= currentDay) {
          lastSaleDay = saleDays[index];
          break;
        }
      }
      const daysSinceLastSale =
        lastSaleDay === undefined
          ? BASELINE_WINDOW_DAYS + 1
          : Math.max(0, currentDay - lastSaleDay);
      const expectedNoSaleDays = clamp(
        Math.ceil(2 / Math.max(baselineDailySales, 0.1)),
        2,
        14,
      );
      const zeroSalesAnomaly = clamp(
        (daysSinceLastSale - expectedNoSaleDays) / 14,
        0,
        1,
      );
      const salesDropScore = clamp(
        (baselineDailySales - recentDailySales) /
          Math.max(baselineDailySales, 0.1),
        0,
        1,
      );
      const inventoryPresenceScore = record.systemOnHand > 0 ? 1 : 0;
      const currentDaySales = salesForDay(currentDay);
      const expectedLedgerOnHand = previousRecord
        ? previousRecord.systemOnHand +
          record.receivedQty +
          record.transferInQty -
          record.transferOutQty -
          currentDaySales
        : record.systemOnHand;
      const reconciliationMismatchScore = clamp(
        Math.abs(record.systemOnHand - expectedLedgerOnHand) /
          Math.max(expectedLedgerOnHand, 1),
        0,
        1,
      );
      const backroomShare =
        record.systemOnHand > 0
          ? clamp(record.backroomQty / record.systemOnHand, 0, 1)
          : 0;
      const backroomConflictScore = clamp(
        backroomShare * zeroSalesAnomaly,
        0,
        1,
      );
      const riskScore = clamp(
        Math.round(
          100 *
            (0.35 * zeroSalesAnomaly +
              0.25 * salesDropScore +
              0.2 * inventoryPresenceScore +
              0.1 * reconciliationMismatchScore +
              0.1 * backroomConflictScore),
        ),
        0,
        100,
      );

      assessments.push({
        date: record.date,
        storeId: record.storeId,
        skuId: record.skuId,
        systemOnHand: record.systemOnHand,
        expectedLedgerOnHand,
        baselineDailySales,
        recentDailySales,
        daysSinceLastSale,
        expectedNoSaleDays,
        zeroSalesAnomaly,
        salesDropScore,
        inventoryPresenceScore,
        reconciliationMismatchScore,
        backroomConflictScore,
        riskScore,
        riskBand: riskBandFor(riskScore),
        evidence: buildEvidence({
          systemOnHand: record.systemOnHand,
          daysSinceLastSale,
          baselineDailySales,
          expectedLedgerOnHand,
          backroomQty: record.backroomQty,
        }),
      });

      previousRecord = record;
    }
  }

  return assessments.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.storeId.localeCompare(right.storeId) ||
      left.skuId.localeCompare(right.skuId),
  );
}

export function createInventoryAlerts(
  assessments: readonly InventoryRiskAssessment[],
  settings: Partial<AlertThresholdSettings> = {},
): InventoryAlert[] {
  const resolved = { ...DEFAULT_ALERT_THRESHOLD_SETTINGS, ...settings };
  return assessments
    .filter(
      (assessment) =>
        assessment.systemOnHand > 0 &&
        assessment.baselineDailySales >= resolved.minimumDailyDemand &&
        assessment.riskScore >= resolved.minimumRiskScore,
    )
    .sort(
      (left, right) =>
        right.riskScore - left.riskScore ||
        right.date.localeCompare(left.date) ||
        left.storeId.localeCompare(right.storeId) ||
        left.skuId.localeCompare(right.skuId),
    )
    .map((assessment) => ({
      alertId: `inventory-risk:${assessment.date}:${assessment.storeId}:${assessment.skuId}`,
      storeId: assessment.storeId,
      skuId: assessment.skuId,
      detectedAt: `${assessment.date}T00:00:00.000Z`,
      severity: assessment.riskBand,
      riskScore: assessment.riskScore,
      reason:
        "Likely inventory discrepancy requiring a staff check; shelf availability has not been confirmed.",
      evidence: [...assessment.evidence],
      status: "NEW",
    }));
}

export function scoreInventoryRisk(
  transactions: readonly Transaction[],
  inventoryRecords: readonly InventoryDailyRecord[],
  settings: Partial<AlertThresholdSettings> = {},
): {
  assessments: InventoryRiskAssessment[];
  alerts: InventoryAlert[];
} {
  const assessments = calculateInventoryRisk(transactions, inventoryRecords);
  return {
    assessments,
    alerts: createInventoryAlerts(assessments, settings),
  };
}
