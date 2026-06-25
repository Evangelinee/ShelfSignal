import * as Papa from "papaparse";

export type CsvRow = Record<string, string>;

export interface CsvParseIssue {
  code: string;
  message: string;
  rowNumber?: number;
}

export interface ParsedCsv {
  columns: string[];
  rows: CsvRow[];
  issues: CsvParseIssue[];
}

const parserConfig: Papa.ParseConfig<CsvRow> = {
  header: true,
  skipEmptyLines: "greedy",
  dynamicTyping: false,
  transformHeader: (header) => header.replace(/^\uFEFF/, "").trim(),
};

function normaliseResult(result: Papa.ParseResult<CsvRow>): ParsedCsv {
  return {
    columns: result.meta.fields ?? [],
    rows: result.data,
    issues: result.errors.map((error) => ({
      code: error.code,
      message: error.message,
      rowNumber: typeof error.row === "number" ? error.row + 2 : undefined,
    })),
  };
}

export function parseCsvText(csvText: string): ParsedCsv {
  return normaliseResult(Papa.parse<CsvRow>(csvText, parserConfig));
}

/**
 * Parses a browser File without uploading it or reading it on a server.
 */
export function parseCsvFile(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvRow>(file, {
      ...parserConfig,
      complete: (result) => resolve(normaliseResult(result)),
      error: (error) => reject(error),
    });
  });
}
