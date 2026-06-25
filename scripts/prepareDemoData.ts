import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { generateEvaluationSummary } from "../src/engine/evaluation";

const INPUT_FILE = path.resolve("data/raw/Online Retail.xlsx");
const TRANSACTIONS_FILE = path.resolve("public/demo/transactions.csv");
const PRODUCT_MASTER_FILE = path.resolve("public/demo/product_master.csv");
const INVENTORY_FILE = path.resolve("public/demo/inventory_daily.csv");
const GROUND_TRUTH_FILE = path.resolve("data/private/ground_truth_events.csv");
const EVALUATION_FILE = path.resolve("public/demo/evaluation_summary.json");

const RANDOM_SEED = 20260625;
const MAX_TRANSACTIONS = 12_000;
const SKU_LIMIT = 60;
const INVENTORY_DAYS = 90;
const STORES = ["Store_A", "Store_B", "Store_C"] as const;
const EVENT_TYPES = [
  "phantom_inventory",
  "backroom_misallocation",
  "receiving_discrepancy",
  "real_stockout",
  "no_issue",
] as const;

type StoreId = (typeof STORES)[number];
type EventType = (typeof EVENT_TYPES)[number];

interface SourceRow {
  InvoiceNo?: string | number;
  StockCode?: string | number;
  Description?: string;
  Quantity?: number;
  InvoiceDate?: Date | string | number;
  UnitPrice?: number;
}

interface CleanTransaction {
  sourceIndex: number;
  invoiceId: string;
  transactionDate: string;
  skuId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  storeId: StoreId;
}

interface ProductProfile {
  skuId: string;
  productName: string;
  category: string;
  unitPrice: number;
  reorderPoint: number;
  shelfZone: string;
}

interface PlannedEvent {
  eventId: string;
  date: string;
  storeId: StoreId;
  skuId: string;
  eventType: EventType;
}

interface GroundTruthEvent extends PlannedEvent {
  systemOnHand: number;
  actualShelfQty: number;
  actualBackroomQty: number;
  actualPhysicalTotal: number;
  recordedAdjustment: number;
  reconciliationGap: number;
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function storeForInvoice(invoiceId: string): StoreId {
  return STORES[stableHash(invoiceId) % STORES.length];
}

function toIsoDateTime(value: SourceRow["InvoiceDate"]): string | null {
  let date: Date;

  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    date = new Date(
      Date.UTC(parsed.y, parsed.m - 1, parsed.d, parsed.H, parsed.M, Math.floor(parsed.S)),
    );
  } else if (typeof value === "string" && value.trim()) {
    date = new Date(value);
  } else {
    return null;
  }

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function dateOnly(isoDateTime: string): string {
  return isoDateTime.slice(0, 10);
}

function addUtcDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const midpoint = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[midpoint - 1] + sorted[midpoint]) / 2;
  }
  return sorted[midpoint];
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    ([leftValue, leftCount], [rightValue, rightCount]) =>
      rightCount - leftCount || leftValue.localeCompare(rightValue),
  )[0][0];
}

function categoryFor(description: string): string {
  const text = description.toUpperCase();
  if (/CHRISTMAS|XMAS|SANTA|TREE/.test(text)) return "Seasonal";
  if (/BAG|PURSE|WALLET/.test(text)) return "Bags & Accessories";
  if (/MUG|CUP|PLATE|BOWL|GLASS|TEA|KITCHEN/.test(text)) return "Kitchen & Dining";
  if (/LIGHT|LAMP|CANDLE|LANTERN/.test(text)) return "Lighting & Candles";
  if (/CARD|WRAP|RIBBON|TAPE|PAPER/.test(text)) return "Stationery & Gift Wrap";
  if (/TOY|DOLL|GAME|PUZZLE/.test(text)) return "Toys & Games";
  if (/FRAME|CLOCK|MIRROR|HOOK|HOLDER|DECORATION/.test(text)) return "Home Decor";
  return "General Merchandise";
}

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv<T extends object>(rows: T[], headers: (keyof T)[]): string {
  const lines = [headers.map(String).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function ensureOutputDirectories(): void {
  for (const file of [
    TRANSACTIONS_FILE,
    PRODUCT_MASTER_FILE,
    INVENTORY_FILE,
    GROUND_TRUTH_FILE,
    EVALUATION_FILE,
  ]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
}

function cleanSourceRows(sourceRows: SourceRow[]): CleanTransaction[] {
  const cleaned: CleanTransaction[] = [];

  sourceRows.forEach((row, sourceIndex) => {
    const invoiceId = String(row.InvoiceNo ?? "").trim();
    const skuId = String(row.StockCode ?? "").trim();
    const productName = String(row.Description ?? "").trim();
    const quantity = Number(row.Quantity);
    const unitPrice = Number(row.UnitPrice);
    const transactionDate = toIsoDateTime(row.InvoiceDate);

    if (
      !invoiceId ||
      invoiceId.toUpperCase().startsWith("C") ||
      !skuId ||
      !productName ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      !transactionDate
    ) {
      return;
    }

    cleaned.push({
      sourceIndex,
      invoiceId,
      transactionDate,
      skuId,
      productName,
      quantity,
      unitPrice: roundMoney(unitPrice),
      storeId: storeForInvoice(invoiceId),
    });
  });

  return cleaned;
}

function selectTopSkus(cleaned: CleanTransaction[]): string[] {
  const salesBySku = new Map<string, number>();
  for (const row of cleaned) {
    salesBySku.set(row.skuId, (salesBySku.get(row.skuId) ?? 0) + row.quantity);
  }

  return [...salesBySku.entries()]
    .sort(
      ([leftSku, leftQuantity], [rightSku, rightQuantity]) =>
        rightQuantity - leftQuantity || leftSku.localeCompare(rightSku),
    )
    .slice(0, SKU_LIMIT)
    .map(([skuId]) => skuId);
}

function selectBrowserTransactions(
  selectedRows: CleanTransaction[],
): CleanTransaction[] {
  return [...selectedRows]
    .sort((left, right) => {
      const leftHash = stableHash(
        `${RANDOM_SEED}|${left.invoiceId}|${left.skuId}|${left.transactionDate}|${left.sourceIndex}`,
      );
      const rightHash = stableHash(
        `${RANDOM_SEED}|${right.invoiceId}|${right.skuId}|${right.transactionDate}|${right.sourceIndex}`,
      );
      return leftHash - rightHash || left.sourceIndex - right.sourceIndex;
    })
    .slice(0, MAX_TRANSACTIONS)
    .sort(
      (left, right) =>
        left.transactionDate.localeCompare(right.transactionDate) ||
        left.invoiceId.localeCompare(right.invoiceId) ||
        left.skuId.localeCompare(right.skuId) ||
        left.sourceIndex - right.sourceIndex,
    );
}

function buildProductMaster(
  selectedRows: CleanTransaction[],
  selectedSkus: string[],
): ProductProfile[] {
  const rowsBySku = new Map<string, CleanTransaction[]>();
  for (const row of selectedRows) {
    const rows = rowsBySku.get(row.skuId) ?? [];
    rows.push(row);
    rowsBySku.set(row.skuId, rows);
  }

  return selectedSkus.map((skuId) => {
    const rows = rowsBySku.get(skuId) ?? [];
    const totalQuantity = rows.reduce((sum, row) => sum + row.quantity, 0);
    const observedDays = new Set(rows.map((row) => dateOnly(row.transactionDate))).size;
    const averageDailySales = totalQuantity / Math.max(1, observedDays);

    return {
      skuId,
      productName: mostCommon(rows.map((row) => row.productName)),
      category: categoryFor(rows[0].productName),
      unitPrice: roundMoney(median(rows.map((row) => row.unitPrice))),
      reorderPoint: Math.max(8, Math.ceil(Math.min(averageDailySales, 100) * 3)),
      shelfZone: `Zone_${String.fromCharCode(65 + (stableHash(skuId) % 6))}`,
    };
  });
}

function planEvents(
  dates: string[],
  selectedSkus: string[],
  random: () => number,
): Map<string, PlannedEvent> {
  const candidates: Array<{ date: string; storeId: StoreId; skuId: string }> = [];
  const eligibleDates = dates.slice(7, -2);

  for (const date of eligibleDates) {
    for (const storeId of STORES) {
      for (const skuId of selectedSkus) {
        candidates.push({ date, storeId, skuId });
      }
    }
  }

  const chosen = shuffle(candidates, random).slice(0, 40);
  const events = new Map<string, PlannedEvent>();

  chosen
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.storeId.localeCompare(right.storeId) ||
        left.skuId.localeCompare(right.skuId),
    )
    .forEach((candidate, index) => {
      const eventType = EVENT_TYPES[index % EVENT_TYPES.length];
      const event: PlannedEvent = {
        eventId: `EVT-${String(index + 1).padStart(3, "0")}`,
        ...candidate,
        eventType,
      };
      events.set(`${event.date}|${event.storeId}|${event.skuId}`, event);
    });

  return events;
}

function generateInventory(
  selectedRows: CleanTransaction[],
  products: ProductProfile[],
  dates: string[],
  events: Map<string, PlannedEvent>,
  random: () => number,
): {
  inventoryRows: Array<Record<string, unknown>>;
  groundTruthRows: GroundTruthEvent[];
} {
  const salesByKey = new Map<string, number>();
  const dateSet = new Set(dates);

  for (const row of selectedRows) {
    const date = dateOnly(row.transactionDate);
    if (!dateSet.has(date)) continue;
    const key = `${date}|${row.storeId}|${row.skuId}`;
    salesByKey.set(key, (salesByKey.get(key) ?? 0) + row.quantity);
  }

  const inventoryRows: Array<Record<string, unknown>> = [];
  const groundTruthRows: GroundTruthEvent[] = [];

  for (const product of products) {
    for (const storeId of STORES) {
      const demandSeries = dates.map(
        (date) => salesByKey.get(`${date}|${storeId}|${product.skuId}`) ?? 0,
      );
      const averageDemand =
        demandSeries.reduce((sum, quantity) => sum + quantity, 0) / INVENTORY_DAYS;
      let previousSystemOnHand = Math.max(
        product.reorderPoint * 2,
        Math.ceil(averageDemand * 14),
        20 + (stableHash(`${product.skuId}|${storeId}`) % 60),
      );

      dates.forEach((date, dayIndex) => {
        const key = `${date}|${storeId}|${product.skuId}`;
        const event = events.get(key);
        const dailySales = demandSeries[dayIndex];
        let receivedQty = 0;
        const transferInQty =
          dayIndex > 0 && stableHash(`${key}|in`) % 29 === 0
            ? 2 + (stableHash(`${key}|in-qty`) % 8)
            : 0;
        const transferOutQty =
          dayIndex > 0 && stableHash(`${key}|out`) % 37 === 0
            ? 1 + (stableHash(`${key}|out-qty`) % 5)
            : 0;
        let recordedAdjustment =
          stableHash(`${key}|adjustment`) % 97 === 0
            ? (stableHash(`${key}|adjustment-direction`) % 2 === 0 ? 1 : -1) *
              (1 + (stableHash(`${key}|adjustment-size`) % 3))
            : 0;

        const projected =
          previousSystemOnHand +
          transferInQty -
          transferOutQty -
          dailySales -
          recordedAdjustment;

        if (projected < product.reorderPoint) {
          const targetStock = Math.max(
            product.reorderPoint * 3,
            Math.ceil(averageDemand * 18),
            dailySales + product.reorderPoint * 2,
          );
          receivedQty = Math.max(0, targetStock - projected);
        } else if (dayIndex % 14 === stableHash(`${product.skuId}|${storeId}`) % 14) {
          receivedQty = Math.max(product.reorderPoint, Math.ceil(averageDemand * 7));
        }

        if (event?.eventType === "receiving_discrepancy") {
          receivedQty = Math.max(receivedQty, 8 + Math.floor(random() * 18));
          recordedAdjustment = 3 + Math.floor(random() * 8);
        }

        let systemOnHand =
          previousSystemOnHand +
          receivedQty +
          transferInQty -
          transferOutQty -
          dailySales -
          recordedAdjustment;

        if (event?.eventType === "real_stockout") {
          recordedAdjustment += systemOnHand;
          systemOnHand = 0;
        } else if (
          event &&
          (event.eventType === "phantom_inventory" ||
            event.eventType === "backroom_misallocation") &&
          systemOnHand <= 0
        ) {
          receivedQty += product.reorderPoint + 5;
          systemOnHand =
            previousSystemOnHand +
            receivedQty +
            transferInQty -
            transferOutQty -
            dailySales -
            recordedAdjustment;
        }

        systemOnHand = Math.max(0, Math.round(systemOnHand));
        const recordedBackroomQty =
          systemOnHand === 0
            ? 0
            : Math.min(
                systemOnHand,
                Math.max(0, Math.floor(systemOnHand * (0.2 + random() * 0.45))),
              );

        inventoryRows.push({
          date,
          storeId,
          skuId: product.skuId,
          systemOnHand,
          backroomQty: recordedBackroomQty,
          receivedQty,
          transferInQty,
          transferOutQty,
        });

        if (event) {
          let actualShelfQty = Math.max(0, systemOnHand - recordedBackroomQty);
          let actualBackroomQty = recordedBackroomQty;
          let reconciliationGap = 0;

          if (event.eventType === "phantom_inventory") {
            actualShelfQty = 0;
            actualBackroomQty = 0;
            reconciliationGap = systemOnHand;
          } else if (event.eventType === "backroom_misallocation") {
            actualShelfQty = 0;
            actualBackroomQty = Math.max(1, systemOnHand);
          } else if (event.eventType === "receiving_discrepancy") {
            reconciliationGap = Math.max(1, recordedAdjustment);
            const actualTotal = Math.max(0, systemOnHand - reconciliationGap);
            actualBackroomQty = Math.min(recordedBackroomQty, actualTotal);
            actualShelfQty = actualTotal - actualBackroomQty;
          } else if (event.eventType === "real_stockout") {
            actualShelfQty = 0;
            actualBackroomQty = 0;
          }

          groundTruthRows.push({
            ...event,
            systemOnHand,
            actualShelfQty,
            actualBackroomQty,
            actualPhysicalTotal: actualShelfQty + actualBackroomQty,
            recordedAdjustment,
            reconciliationGap,
          });
        }

        previousSystemOnHand = systemOnHand;
      });
    }
  }

  inventoryRows.sort(
    (left, right) =>
      String(left.date).localeCompare(String(right.date)) ||
      String(left.storeId).localeCompare(String(right.storeId)) ||
      String(left.skuId).localeCompare(String(right.skuId)),
  );
  groundTruthRows.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.storeId.localeCompare(right.storeId) ||
      left.skuId.localeCompare(right.skuId),
  );

  return { inventoryRows, groundTruthRows };
}

function main(): void {
  if (!fs.existsSync(INPUT_FILE)) {
    throw new Error(`Expected source workbook was not found: ${INPUT_FILE}`);
  }

  ensureOutputDirectories();
  const workbook = XLSX.readFile(INPUT_FILE, { cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("The source workbook does not contain a worksheet.");
  }

  const sourceRows = XLSX.utils.sheet_to_json<SourceRow>(
    workbook.Sheets[firstSheetName],
    { defval: null, raw: true },
  );
  const cleaned = cleanSourceRows(sourceRows);
  const selectedSkus = selectTopSkus(cleaned);
  const selectedSkuSet = new Set(selectedSkus);
  const selectedRows = cleaned.filter((row) => selectedSkuSet.has(row.skuId));
  const browserTransactions = selectBrowserTransactions(selectedRows);
  const products = buildProductMaster(selectedRows, selectedSkus);

  const latestDate = selectedRows.reduce(
    (latest, row) => (row.transactionDate > latest ? row.transactionDate : latest),
    selectedRows[0].transactionDate,
  );
  const inventoryEnd = new Date(`${dateOnly(latestDate)}T00:00:00.000Z`);
  const inventoryStart = addUtcDays(inventoryEnd, -(INVENTORY_DAYS - 1));
  const inventoryDates = Array.from({ length: INVENTORY_DAYS }, (_, index) =>
    addUtcDays(inventoryStart, index).toISOString().slice(0, 10),
  );

  const random = createSeededRandom(RANDOM_SEED);
  const plannedEvents = planEvents(inventoryDates, selectedSkus, random);
  const { inventoryRows, groundTruthRows } = generateInventory(
    selectedRows,
    products,
    inventoryDates,
    plannedEvents,
    random,
  );

  const publicTransactions = browserTransactions.map(
    ({ invoiceId, transactionDate, skuId, productName, quantity, unitPrice, storeId }) => ({
      invoiceId,
      transactionDate,
      skuId,
      productName,
      quantity,
      unitPrice,
      storeId,
    }),
  );

  fs.writeFileSync(
    TRANSACTIONS_FILE,
    toCsv(publicTransactions, [
      "invoiceId",
      "transactionDate",
      "skuId",
      "productName",
      "quantity",
      "unitPrice",
      "storeId",
    ]),
  );
  fs.writeFileSync(
    PRODUCT_MASTER_FILE,
    toCsv(products, [
      "skuId",
      "productName",
      "category",
      "unitPrice",
      "reorderPoint",
      "shelfZone",
    ]),
  );
  fs.writeFileSync(
    INVENTORY_FILE,
    toCsv(inventoryRows, [
      "date",
      "storeId",
      "skuId",
      "systemOnHand",
      "backroomQty",
      "receivedQty",
      "transferInQty",
      "transferOutQty",
    ]),
  );
  fs.writeFileSync(
    GROUND_TRUTH_FILE,
    toCsv(groundTruthRows, [
      "eventId",
      "date",
      "storeId",
      "skuId",
      "eventType",
      "systemOnHand",
      "actualShelfQty",
      "actualBackroomQty",
      "actualPhysicalTotal",
      "recordedAdjustment",
      "reconciliationGap",
    ]),
  );

  generateEvaluationSummary();

  console.log(`Source rows read: ${sourceRows.length.toLocaleString()}`);
  console.log(`Rows retained after cleaning: ${cleaned.length.toLocaleString()}`);
  console.log(`Number of SKUs: ${selectedSkus.length}`);
  console.log(`Number of stores: ${STORES.length}`);
  console.log(`Generated transactions: ${publicTransactions.length.toLocaleString()}`);
  console.log(`Generated inventory records: ${inventoryRows.length.toLocaleString()}`);
  console.log(`Injected hidden events: ${groundTruthRows.length}`);
  console.log("Output files:");
  for (const file of [
    TRANSACTIONS_FILE,
    PRODUCT_MASTER_FILE,
    INVENTORY_FILE,
    GROUND_TRUTH_FILE,
    EVALUATION_FILE,
  ]) {
    console.log(`- ${path.relative(process.cwd(), file)}`);
  }
}

main();
