import type { CsvRow, ParsedCsv } from "./csvParser";
import type {
  InventoryDailyRecord,
  ProductMaster,
  RejectedRow,
  Transaction,
  ValidationIssue,
  ValidationResult,
} from "./types";

export type DatasetType =
  | "transactions"
  | "inventory_daily"
  | "product_master";

export interface ValidationContext {
  knownSkuIds?: ReadonlySet<string> | readonly string[];
}

export interface UploadedDatasetValidation {
  transactions: ValidationResult<Transaction>;
  inventoryDaily: ValidationResult<InventoryDailyRecord>;
  productMaster: ValidationResult<ProductMaster>;
}

type SupportedRow = Transaction | InventoryDailyRecord | ProductMaster;

const MANDATORY_COLUMNS: Record<DatasetType, readonly string[]> = {
  transactions: [
    "invoiceId",
    "transactionDate",
    "skuId",
    "productName",
    "quantity",
    "unitPrice",
    "storeId",
  ],
  inventory_daily: [
    "date",
    "storeId",
    "skuId",
    "systemOnHand",
    "backroomQty",
    "receivedQty",
    "transferInQty",
    "transferOutQty",
  ],
  product_master: [
    "skuId",
    "productName",
    "category",
    "unitPrice",
    "reorderPoint",
    "shelfZone",
  ],
};

function issue(
  severity: "error" | "warning",
  code: string,
  message: string,
  rowNumber?: number,
  column?: string,
  value?: unknown,
): ValidationIssue {
  return { severity, code, message, rowNumber, column, value };
}

function isValidDate(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(trimmed);
  if (!isoMatch) return false;

  const [, year, month, day] = isoMatch;
  const calendarDate = `${year}-${month}-${day}`;
  const date = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  );
  if (date.toISOString().slice(0, 10) !== calendarDate) return false;

  return trimmed === calendarDate || !Number.isNaN(Date.parse(trimmed));
}

function requiredText(
  row: CsvRow,
  column: string,
  rowNumber: number,
  errors: ValidationIssue[],
): string {
  const value = row[column]?.trim() ?? "";
  if (!value) {
    errors.push(
      issue(
        "error",
        "MISSING_VALUE",
        `${column} is required.`,
        rowNumber,
        column,
        row[column],
      ),
    );
  }
  return value;
}

function numericValue(
  row: CsvRow,
  column: string,
  rowNumber: number,
  errors: ValidationIssue[],
): number {
  const rawValue = row[column]?.trim() ?? "";
  const value = Number(rawValue);
  if (!rawValue || !Number.isFinite(value)) {
    errors.push(
      issue(
        "error",
        "NON_NUMERIC_VALUE",
        `${column} must be numeric.`,
        rowNumber,
        column,
        row[column],
      ),
    );
    return Number.NaN;
  }
  return value;
}

function validateTransactionRow(
  row: CsvRow,
  rowNumber: number,
  knownSkuIds: ReadonlySet<string> | undefined,
): { value?: Transaction; errors: ValidationIssue[]; warnings: ValidationIssue[] } {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const invoiceId = requiredText(row, "invoiceId", rowNumber, errors);
  const transactionDate = requiredText(
    row,
    "transactionDate",
    rowNumber,
    errors,
  );
  const skuId = requiredText(row, "skuId", rowNumber, errors);
  const productName = requiredText(row, "productName", rowNumber, errors);
  const storeId = requiredText(row, "storeId", rowNumber, errors);
  const quantity = numericValue(row, "quantity", rowNumber, errors);
  const unitPrice = numericValue(row, "unitPrice", rowNumber, errors);

  if (transactionDate && !isValidDate(transactionDate)) {
    errors.push(
      issue(
        "error",
        "INVALID_DATE",
        "transactionDate must be a valid ISO date or date-time.",
        rowNumber,
        "transactionDate",
        transactionDate,
      ),
    );
  }
  if (Number.isFinite(quantity) && quantity <= 0) {
    errors.push(
      issue(
        "error",
        "NON_POSITIVE_QUANTITY",
        "quantity must be greater than zero.",
        rowNumber,
        "quantity",
        quantity,
      ),
    );
  }
  if (knownSkuIds && skuId && !knownSkuIds.has(skuId)) {
    errors.push(
      issue(
        "error",
        "UNKNOWN_SKU",
        `SKU ${skuId} does not exist in product_master.csv.`,
        rowNumber,
        "skuId",
        skuId,
      ),
    );
  }

  return {
    errors,
    warnings,
    value:
      errors.length === 0
        ? {
            invoiceId,
            transactionDate,
            skuId,
            productName,
            quantity,
            unitPrice,
            storeId,
          }
        : undefined,
  };
}

function validateInventoryRow(
  row: CsvRow,
  rowNumber: number,
  knownSkuIds: ReadonlySet<string> | undefined,
): {
  value?: InventoryDailyRecord;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const date = requiredText(row, "date", rowNumber, errors);
  const storeId = requiredText(row, "storeId", rowNumber, errors);
  const skuId = requiredText(row, "skuId", rowNumber, errors);
  const systemOnHand = numericValue(row, "systemOnHand", rowNumber, errors);
  const backroomQty = numericValue(row, "backroomQty", rowNumber, errors);
  const receivedQty = numericValue(row, "receivedQty", rowNumber, errors);
  const transferInQty = numericValue(row, "transferInQty", rowNumber, errors);
  const transferOutQty = numericValue(row, "transferOutQty", rowNumber, errors);

  if (date && !isValidDate(date)) {
    errors.push(
      issue(
        "error",
        "INVALID_DATE",
        "date must be a valid ISO date.",
        rowNumber,
        "date",
        date,
      ),
    );
  }
  if (Number.isFinite(systemOnHand) && systemOnHand < 0) {
    errors.push(
      issue(
        "error",
        "NEGATIVE_SYSTEM_ON_HAND",
        "systemOnHand cannot be negative.",
        rowNumber,
        "systemOnHand",
        systemOnHand,
      ),
    );
  }
  if (knownSkuIds && skuId && !knownSkuIds.has(skuId)) {
    errors.push(
      issue(
        "error",
        "UNKNOWN_SKU",
        `SKU ${skuId} does not exist in product_master.csv.`,
        rowNumber,
        "skuId",
        skuId,
      ),
    );
  }

  return {
    errors,
    warnings,
    value:
      errors.length === 0
        ? {
            date,
            storeId,
            skuId,
            systemOnHand,
            backroomQty,
            receivedQty,
            transferInQty,
            transferOutQty,
          }
        : undefined,
  };
}

function validateProductRow(
  row: CsvRow,
  rowNumber: number,
): { value?: ProductMaster; errors: ValidationIssue[]; warnings: ValidationIssue[] } {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const skuId = requiredText(row, "skuId", rowNumber, errors);
  const productName = requiredText(row, "productName", rowNumber, errors);
  const category = requiredText(row, "category", rowNumber, errors);
  const shelfZone = requiredText(row, "shelfZone", rowNumber, errors);
  const unitPrice = numericValue(row, "unitPrice", rowNumber, errors);
  const reorderPoint = numericValue(row, "reorderPoint", rowNumber, errors);

  return {
    errors,
    warnings,
    value:
      errors.length === 0
        ? {
            skuId,
            productName,
            category,
            unitPrice,
            reorderPoint,
            shelfZone,
          }
        : undefined,
  };
}

function knownSkuSet(
  value: ValidationContext["knownSkuIds"],
): ReadonlySet<string> | undefined {
  if (!value) return undefined;
  return value instanceof Set ? value : new Set(value);
}

function emptyResult<T>(
  errors: ValidationIssue[],
  rejectedRows: RejectedRow[] = [],
  warnings: ValidationIssue[] = [],
): ValidationResult<T> {
  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    validRowCount: 0,
    rejectedRowCount: rejectedRows.length,
    validRows: [],
    rejectedRows,
    preview: [],
  };
}

export function validateParsedCsv(
  datasetType: "transactions",
  parsed: ParsedCsv,
  context?: ValidationContext,
): ValidationResult<Transaction>;
export function validateParsedCsv(
  datasetType: "inventory_daily",
  parsed: ParsedCsv,
  context?: ValidationContext,
): ValidationResult<InventoryDailyRecord>;
export function validateParsedCsv(
  datasetType: "product_master",
  parsed: ParsedCsv,
  context?: ValidationContext,
): ValidationResult<ProductMaster>;
export function validateParsedCsv(
  datasetType: DatasetType,
  parsed: ParsedCsv,
  context: ValidationContext = {},
): ValidationResult<SupportedRow> {
  const missingColumns = MANDATORY_COLUMNS[datasetType].filter(
    (column) => !parsed.columns.includes(column),
  );
  const parserErrors = parsed.issues.map((parserIssue) =>
    issue(
      "error",
      `CSV_${parserIssue.code}`,
      parserIssue.message,
      parserIssue.rowNumber,
    ),
  );

  if (missingColumns.length > 0) {
    const missingError = issue(
      "error",
      "MISSING_COLUMNS",
      `Missing mandatory columns: ${missingColumns.join(", ")}.`,
    );
    const allErrors = [missingError, ...parserErrors];
    const rejectedRows = parsed.rows.map((row, index) => ({
      rowNumber: index + 2,
      row,
      issues: [missingError],
    }));
    return emptyResult(allErrors, rejectedRows);
  }

  const errors: ValidationIssue[] = parserErrors.filter(
    (parserError) => parserError.rowNumber === undefined,
  );
  const warnings: ValidationIssue[] = [];
  const validRows: SupportedRow[] = [];
  const rejectedRows: RejectedRow[] = [];
  const knownSkus = knownSkuSet(context.knownSkuIds);
  const duplicateInventoryKeys = new Map<string, number>();
  const parserErrorsByRow = new Map<number, ValidationIssue[]>();

  for (const parserError of parserErrors) {
    if (parserError.rowNumber === undefined) continue;
    const rowErrors = parserErrorsByRow.get(parserError.rowNumber) ?? [];
    rowErrors.push(parserError);
    parserErrorsByRow.set(parserError.rowNumber, rowErrors);
  }

  parsed.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    let rowResult:
      | ReturnType<typeof validateTransactionRow>
      | ReturnType<typeof validateInventoryRow>
      | ReturnType<typeof validateProductRow>;

    if (datasetType === "transactions") {
      rowResult = validateTransactionRow(row, rowNumber, knownSkus);
    } else if (datasetType === "inventory_daily") {
      rowResult = validateInventoryRow(row, rowNumber, knownSkus);
      const date = row.date?.trim();
      const storeId = row.storeId?.trim();
      const skuId = row.skuId?.trim();
      if (date && storeId && skuId) {
        const key = `${date}\u0000${storeId}\u0000${skuId}`;
        const firstRowNumber = duplicateInventoryKeys.get(key);
        if (firstRowNumber !== undefined) {
          rowResult.errors.push(
            issue(
              "error",
              "DUPLICATE_INVENTORY_RECORD",
              `Duplicate inventory record; the same date, storeId, and skuId first appeared on row ${firstRowNumber}.`,
              rowNumber,
            ),
          );
          rowResult.value = undefined;
        } else {
          duplicateInventoryKeys.set(key, rowNumber);
        }
      }
    } else {
      rowResult = validateProductRow(row, rowNumber);
    }

    rowResult.errors.push(...(parserErrorsByRow.get(rowNumber) ?? []));
    errors.push(...rowResult.errors);
    warnings.push(...rowResult.warnings);

    if (rowResult.errors.length > 0 || !rowResult.value) {
      rejectedRows.push({
        rowNumber,
        row,
        issues: rowResult.errors,
      });
    } else {
      validRows.push(rowResult.value);
    }
  });

  const extraColumns = parsed.columns.filter(
    (column) => !MANDATORY_COLUMNS[datasetType].includes(column),
  );
  if (extraColumns.length > 0) {
    warnings.push(
      issue(
        "warning",
        "EXTRA_COLUMNS",
        `Unrecognised columns will be preserved in source rows but are not used: ${extraColumns.join(", ")}.`,
      ),
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    validRowCount: validRows.length,
    rejectedRowCount: rejectedRows.length,
    validRows,
    rejectedRows,
    preview: validRows.slice(0, 10),
  };
}

export function getKnownSkuIds(
  productResult: ValidationResult<ProductMaster>,
): ReadonlySet<string> {
  return new Set(productResult.validRows.map((product) => product.skuId));
}

/**
 * Validates the three supported uploads together so transaction and inventory
 * SKU references are always checked against the uploaded product master.
 */
export function validateUploadedDatasets(input: {
  transactions: ParsedCsv;
  inventoryDaily: ParsedCsv;
  productMaster: ParsedCsv;
}): UploadedDatasetValidation {
  const productMaster = validateParsedCsv(
    "product_master",
    input.productMaster,
  );
  const knownSkuIds = getKnownSkuIds(productMaster);

  return {
    productMaster,
    transactions: validateParsedCsv("transactions", input.transactions, {
      knownSkuIds,
    }),
    inventoryDaily: validateParsedCsv(
      "inventory_daily",
      input.inventoryDaily,
      { knownSkuIds },
    ),
  };
}
