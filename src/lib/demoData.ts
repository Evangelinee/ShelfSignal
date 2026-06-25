import { parseCsvText, type ParsedCsv } from "./csvParser";

export interface BrowserDatasets {
  transactions: ParsedCsv;
  inventoryDaily: ParsedCsv;
  productMaster: ParsedCsv;
}

const DEMO_FILES = {
  transactions: "/demo/transactions.csv",
  inventoryDaily: "/demo/inventory_daily.csv",
  productMaster: "/demo/product_master.csv",
} as const;

export async function loadBundledDemoData(): Promise<BrowserDatasets> {
  const entries = await Promise.all(
    Object.entries(DEMO_FILES).map(async ([key, url]) => {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Could not load bundled demo file: ${url}`);
      }
      return [key, parseCsvText(await response.text())] as const;
    }),
  );
  return Object.fromEntries(entries) as unknown as BrowserDatasets;
}
