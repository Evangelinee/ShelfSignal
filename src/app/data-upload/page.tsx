"use client";

import {
  AlertCircle,
  Clock3,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";

import { AppShell } from "../../components/AppShell";
import { MetricLabel } from "../../components/MetricLabel";
import { runFPGrowth } from "../../engine/fpGrowth";
import {
  runInventoryOperationsAgent,
  type InventoryAgentResult,
} from "../../engine/inventoryAgent";
import { parseCsvFile, type ParsedCsv } from "../../lib/csvParser";
import { validateParsedCsv, validateUploadedDatasets } from "../../lib/dataValidator";
import { loadBundledDemoData, type BrowserDatasets } from "../../lib/demoData";
import {
  clearTaskFeedback,
  createStoredTaskFeedback,
  DEFAULT_ANALYSIS_PREFERENCES,
  readAnalysisPreferences,
  readDatasetHistory,
  readTaskFeedback,
  saveAnalysisPreferences,
  saveDatasetHistoryEntry,
  saveTaskFeedback,
  type AnalysisPreferences,
  type DatasetHistoryEntry,
  TASK_FEEDBACK_NOTICE,
  type StoredTaskFeedback,
} from "../../lib/storage";
import type { RecommendedTask, ValidationIssue } from "../../lib/types";

type FileKey = keyof BrowserDatasets;
const PAGE_SIZE = 10;

const card: CSSProperties = {
  background: "white",
  border: "1px solid #dfe5e2",
  borderRadius: 12,
  padding: 20,
  boxShadow: "0 4px 16px rgba(31, 55, 47, 0.06)",
  transition: "transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease",
};

const button: CSSProperties = {
  border: 0,
  borderRadius: 8,
  padding: "11px 16px",
  fontWeight: 700,
  cursor: "pointer",
};

function inputStyle(): CSSProperties {
  return {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 10px",
    border: "1px solid #bdc9c4",
    borderRadius: 7,
  };
}

function issuesFor(dataset: ParsedCsv | undefined, key: FileKey, productMaster?: ParsedCsv) {
  if (!dataset) return undefined;
  if (key === "productMaster") return validateParsedCsv("product_master", dataset);
  const knownSkuIds = productMaster
    ? new Set(
        validateParsedCsv("product_master", productMaster).validRows.map(
          ({ skuId }) => skuId,
        ),
      )
    : undefined;
  return key === "transactions"
    ? validateParsedCsv("transactions", dataset, { knownSkuIds })
    : validateParsedCsv("inventory_daily", dataset, { knownSkuIds });
}

function FeedbackForm({
  task,
  systemOnHand,
  existing,
  onSaved,
}: {
  task: RecommendedTask;
  systemOnHand: number;
  existing?: StoredTaskFeedback;
  onSaved: (record: StoredTaskFeedback) => void;
}) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const record = createStoredTaskFeedback(
        {
          taskId: task.taskId,
          actualShelfQty: Number(form.get("actualShelfQty")),
          actualBackroomQty: Number(form.get("actualBackroomQty")),
          staffNote: String(form.get("staffNote") ?? ""),
          confirmedBy: String(form.get("confirmedBy") ?? ""),
          confirmedAt: String(form.get("confirmedAt") ?? ""),
        },
        systemOnHand,
      );
      saveTaskFeedback(record);
      onSaved(record);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save feedback.");
    }
  }

  const localDateTime = existing
    ? existing.feedback.confirmedAt.slice(0, 16)
    : new Date().toISOString().slice(0, 16);

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10, marginTop: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
        <label>
          <span>Actual shelf quantity</span>
          <input name="actualShelfQty" type="number" min="0" required defaultValue={existing?.feedback.actualShelfQty ?? ""} style={inputStyle()} />
        </label>
        <label>
          <span>Actual backroom quantity</span>
          <input name="actualBackroomQty" type="number" min="0" required defaultValue={existing?.feedback.actualBackroomQty ?? ""} style={inputStyle()} />
        </label>
        <label>
          <span>Reviewer name or initials</span>
          <input name="confirmedBy" required defaultValue={existing?.feedback.confirmedBy ?? ""} style={inputStyle()} />
        </label>
        <label>
          <span>Confirmation timestamp</span>
          <input name="confirmedAt" type="datetime-local" required defaultValue={localDateTime} style={inputStyle()} />
        </label>
      </div>
      <label>
        <span>Staff note</span>
        <textarea name="staffNote" rows={3} defaultValue={existing?.feedback.staffNote ?? ""} style={inputStyle()} />
      </label>
      {error && <p role="alert" style={{ color: "#a12828", margin: 0 }}>{error}</p>}
      {existing && (
        <p style={{ color: "#116149", margin: 0 }}>
          Saved outcome: {existing.outcome.replaceAll("_", " ")} · {existing.status}
        </p>
      )}
      <button type="submit" style={{ ...button, background: "#116149", color: "white", justifySelf: "start" }}>
        Confirm review
      </button>
    </form>
  );
}

export default function DataUploadPage() {
  const [datasets, setDatasets] = useState<Partial<BrowserDatasets>>({});
  const [fileNames, setFileNames] = useState<Partial<Record<FileKey, string>>>({});
  const [analysis, setAnalysis] = useState<InventoryAgentResult>();
  const [feedback, setFeedback] = useState<Record<string, StoredTaskFeedback>>({});
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [preferences, setPreferences] = useState<AnalysisPreferences>({
    ...DEFAULT_ANALYSIS_PREFERENCES,
  });
  const [history, setHistory] = useState<DatasetHistoryEntry[]>([]);

  useEffect(() => {
    setFeedback(readTaskFeedback());
    setPreferences(readAnalysisPreferences());
    setHistory(readDatasetHistory());
  }, []);

  const validations = useMemo(
    () => ({
      transactions: issuesFor(datasets.transactions, "transactions", datasets.productMaster),
      inventoryDaily: issuesFor(datasets.inventoryDaily, "inventoryDaily", datasets.productMaster),
      productMaster: issuesFor(datasets.productMaster, "productMaster"),
    }),
    [datasets],
  );

  const combinedValidation = useMemo(() => {
    if (!datasets.transactions || !datasets.inventoryDaily || !datasets.productMaster) return undefined;
    return validateUploadedDatasets({
      transactions: datasets.transactions,
      inventoryDaily: datasets.inventoryDaily,
      productMaster: datasets.productMaster,
    });
  }, [datasets]);

  const canRun = Boolean(
    combinedValidation &&
      combinedValidation.transactions.isValid &&
      combinedValidation.inventoryDaily.isValid &&
      combinedValidation.productMaster.isValid,
  );

  const latestInventoryDate =
    combinedValidation?.inventoryDaily.validRows
      .map(({ date }) => date)
      .sort()
      .at(-1) ?? "";
  const latestTransactionDate =
    combinedValidation?.transactions.validRows
      .map(({ transactionDate }) => transactionDate)
      .sort()
      .at(-1) ?? "";
  const dataAgeHours = latestInventoryDate
    ? Math.max(
        0,
        Math.floor(
          (Date.now() - Date.parse(`${latestInventoryDate.slice(0, 10)}T23:59:59Z`)) /
            3_600_000,
        ),
      )
    : undefined;
  const isStale =
    dataAgeHours !== undefined &&
    dataAgeHours > preferences.freshnessWarningHours;
  const feedbackRecords = Object.values(feedback);
  const falseAlerts = feedbackRecords.filter(
    ({ outcome }) => outcome === "FALSE_ALERT",
  ).length;

  async function upload(key: FileKey, file?: File) {
    if (!file) return;
    setBusy(true);
    setMessage(`Parsing ${file.name} locally…`);
    try {
      const parsed = await parseCsvFile(file);
      setDatasets((current) => ({ ...current, [key]: parsed }));
      setFileNames((current) => ({ ...current, [key]: file.name }));
      setAnalysis(undefined);
      setMessage(`${file.name} remains in browser memory only.`);
    } catch {
      setMessage(`Could not parse ${file.name}.`);
    } finally {
      setBusy(false);
    }
  }

  async function loadDemo(reset = false) {
    setBusy(true);
    setMessage("Loading bundled demo data into browser memory…");
    try {
      if (reset) {
        clearTaskFeedback();
        setFeedback({});
      }
      const demo = await loadBundledDemoData();
      setDatasets(demo);
      setFileNames({
        transactions: "Bundled transactions.csv",
        inventoryDaily: "Bundled inventory_daily.csv",
        productMaster: "Bundled product_master.csv",
      });
      setAnalysis(undefined);
      setPage(0);
      setMessage(reset ? "Demo reset complete." : "Bundled demo data loaded locally.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not load demo data.");
    } finally {
      setBusy(false);
    }
  }

  function runAnalysis() {
    if (!canRun || !datasets.transactions || !datasets.inventoryDaily || !datasets.productMaster) return;
    setBusy(true);
    setMessage("Running local analysis…");
    window.setTimeout(() => {
      try {
        const validated = validateUploadedDatasets({
          transactions: datasets.transactions!,
          inventoryDaily: datasets.inventoryDaily!,
          productMaster: datasets.productMaster!,
        });
        const rules = runFPGrowth(validated.transactions.validRows).rules;
        const result = runInventoryOperationsAgent({
          datasets: {
            transactions: datasets.transactions!,
            inventoryDaily: datasets.inventoryDaily!,
            productMaster: datasets.productMaster!,
          },
          associationRules: rules,
          alertThresholds: {
            minimumRiskScore: preferences.minimumRiskScore,
            minimumDailyDemand: preferences.minimumDailyDemand,
          },
        });
        const entry: DatasetHistoryEntry = {
          capturedAt: new Date().toISOString(),
          sourceLabel: Object.values(fileNames).some((name) =>
            name?.startsWith("Bundled"),
          )
            ? "Bundled demo"
            : "Uploaded CSV files",
          inventoryAsOf: latestInventoryDate,
          transactionAsOf: latestTransactionDate,
          inventoryRows: validated.inventoryDaily.validRowCount,
          transactionRows: validated.transactions.validRowCount,
          productRows: validated.productMaster.validRowCount,
        };
        setHistory(saveDatasetHistoryEntry(entry));
        setAnalysis(result);
        setPage(0);
        setMessage(`Analysis completed locally: ${result.recommendedTasks.length} tasks generated.`);
      } catch (caught) {
        setMessage(
          caught instanceof Error
            ? `Analysis could not be completed: ${caught.message}`
            : "Analysis could not be completed. Check the validated files and try again.",
        );
      } finally {
        setBusy(false);
      }
    }, 0);
  }

  const tasks = analysis?.recommendedTasks ?? [];
  const visibleTasks = tasks.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const assessmentByTask = new Map(
    (analysis?.assessments ?? []).map((item) => [
      `task:inventory-risk:${item.date}:${item.storeId}:${item.skuId}`,
      item,
    ]),
  );
  const totalPages = Math.max(1, Math.ceil(tasks.length / PAGE_SIZE));

  const uploadCards: Array<{ key: FileKey; label: string; expected: string }> = [
    { key: "transactions", label: "Transactions", expected: "transactions.csv" },
    { key: "inventoryDaily", label: "Daily inventory", expected: "inventory_daily.csv" },
    { key: "productMaster", label: "Product master", expected: "product_master.csv" },
  ];

  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">Browser-local analysis</p>
        <h1>Local data workspace</h1>
        <p>
          Validate CSV files and generate explainable inventory review tasks
          locally; files are not uploaded to or stored on a server.
        </p>
      </header>
      <div style={{ ...card, background: "#edf7f3", marginBottom: 20 }}>
        <strong>Decision support, not real-time inventory truth.</strong>
        <p style={{ marginBottom: 0 }}>
          {TASK_FEEDBACK_NOTICE} Periodic ERP/POS exports can be loaded hourly,
          daily, or per shift; no live ERP connection is implied.
        </p>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
        <button disabled={busy} onClick={() => loadDemo(false)} style={{ ...button, background: "#d9ebe4", color: "#0e4d3a" }}>
          {busy ? (
            <span className="app-loading">
              <LoaderCircle className="app-spinner" size={14} aria-hidden="true" />
              Working locally…
            </span>
          ) : (
            "Load bundled demo data"
          )}
        </button>
        <button disabled={busy} onClick={() => loadDemo(true)} style={{ ...button, background: "#fff", color: "#873737", border: "1px solid #d8bcbc" }}>
          Reset Demo
        </button>
      </div>

      <section aria-label="CSV uploads" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {uploadCards.map(({ key, label, expected }) => {
          const validation = validations[key];
          return (
            <article className="app-card" key={key} style={card}>
              <h2 style={{ marginTop: 0, fontSize: 20 }}>{label}</h2>
              <p style={{ color: "#5e6d67" }}>Expected: {expected}</p>
              <input
                aria-label={`Upload ${expected}`}
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => upload(key, event.target.files?.[0])}
              />
              <p style={{ fontSize: 14 }}>{fileNames[key] ?? "No file selected"}</p>
              {validation && (
                <div style={{ fontSize: 14 }}>
                  <span
                    className={`app-status ${
                      validation.isValid ? "app-status-success" : "app-status-error"
                    }`}
                  >
                    {validation.isValid ? (
                      <CheckCircle2 size={12} aria-hidden="true" />
                    ) : (
                      <AlertCircle size={12} aria-hidden="true" />
                    )}
                    {validation.isValid ? "Valid" : "Needs attention"}
                  </span>
                  <p>
                    {validation.validRowCount} valid · {validation.rejectedRowCount} rejected · {validation.warnings.length} warnings · {validation.errors.length} errors
                  </p>
                  {validation.errors.slice(0, 3).map((item: ValidationIssue, index: number) => (
                    <p className="app-error" key={`${item.code}-${index}`} role="alert">
                      {item.message}
                    </p>
                  ))}
                  {validation.preview.length > 0 && (
                    <details>
                      <summary>Preview first {Math.min(10, validation.preview.length)} valid rows</summary>
                      <pre style={{ overflow: "auto", maxHeight: 220, background: "#f4f6f5", padding: 10 }}>
                        {JSON.stringify(validation.preview, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="app-card" style={{ marginTop: 18 }}>
        <h2>Data freshness and alert calibration</h2>
        <p className="app-muted">
          Configure cautious pilot thresholds. Settings are stored only in this
          browser and should be calibrated against staff-confirmed outcomes.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14 }}>
          <label>
            <span>Minimum risk score</span>
            <input
              type="number"
              min="0"
              max="100"
              value={preferences.minimumRiskScore}
              onChange={(event) =>
                setPreferences((current) =>
                  saveAnalysisPreferences({
                    ...current,
                    minimumRiskScore: Number(event.target.value),
                  }),
                )
              }
              style={inputStyle()}
            />
          </label>
          <label>
            <span>Minimum daily demand</span>
            <input
              type="number"
              min="0"
              step="0.1"
              value={preferences.minimumDailyDemand}
              onChange={(event) =>
                setPreferences((current) =>
                  saveAnalysisPreferences({
                    ...current,
                    minimumDailyDemand: Number(event.target.value),
                  }),
                )
              }
              style={inputStyle()}
            />
          </label>
          <label>
            <span>Freshness warning after hours</span>
            <input
              type="number"
              min="1"
              value={preferences.freshnessWarningHours}
              onChange={(event) =>
                setPreferences((current) =>
                  saveAnalysisPreferences({
                    ...current,
                    freshnessWarningHours: Number(event.target.value),
                  }),
                )
              }
              style={inputStyle()}
            />
          </label>
        </div>
        {latestInventoryDate && (
          <p className={`app-note ${isStale ? "app-error" : ""}`} style={{ marginTop: 16 }}>
            <Clock3 size={15} aria-hidden="true" />
            Inventory snapshot as of {latestInventoryDate}.{" "}
            {isStale
              ? `This is approximately ${dataAgeHours} hours old and exceeds the configured freshness limit.`
              : "The snapshot is within the configured freshness limit."}
          </p>
        )}
        <p className="app-note" style={{ marginTop: 12 }}>
          Calibration guidance: {feedbackRecords.length} staff outcomes saved,
          including {falseAlerts} false alerts.{" "}
          {feedbackRecords.length < 5
            ? "Collect at least five confirmed outcomes before changing thresholds materially."
            : falseAlerts / feedbackRecords.length > 0.3
              ? "The false-alert share is elevated; consider raising the minimum risk score cautiously."
              : "Current feedback does not suggest an immediate threshold increase."}
        </p>
      </section>

      <div style={{ margin: "24px 0", display: "flex", alignItems: "center", gap: 16 }}>
        <button
          disabled={!canRun || busy}
          onClick={runAnalysis}
          style={{ ...button, background: canRun && !busy ? "#116149" : "#aab5b1", color: "white", cursor: canRun && !busy ? "pointer" : "not-allowed" }}
        >
          {busy ? (
            <span className="app-loading">
              <LoaderCircle className="app-spinner" size={14} aria-hidden="true" />
              Analysing…
            </span>
          ) : (
            "Run Analysis"
          )}
        </button>
        <span aria-live="polite" role="status">{message}</span>
      </div>

      {analysis && (
        <section>
          <h2>Human review tasks</h2>
          <p>
            {tasks.length} tasks · page {page + 1} of {totalPages}. System inventory is never changed automatically.
          </p>
          <div style={{ display: "grid", gap: 16 }}>
            {visibleTasks.map((task) => {
              const assessment = assessmentByTask.get(task.taskId);
              return (
                <article className="app-card" key={task.taskId} style={card}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <strong>{task.action.replaceAll("_", " ")}</strong>
                      <h3 style={{ margin: "6px 0" }}>{task.skuId} · {task.storeId}</h3>
                    </div>
                    <span className="app-status app-status-waiting">
                      <ClipboardCheck size={12} aria-hidden="true" />
                      {(feedback[task.taskId]?.status ?? task.status).replaceAll("_", " ")}
                    </span>
                  </div>
                  <p>{task.rationale}</p>
                  <p>
                    <MetricLabel description="A 0–100 explainable score based on sales gaps, demand, reported stock, and reconciliation signals.">
                      Risk score
                    </MetricLabel>
                    : {assessment?.riskScore ?? "Unknown"}
                  </p>
                  <p><strong>System on hand:</strong> {assessment?.systemOnHand ?? "Unknown"} units</p>
                  <ul>{task.evidence.slice(0, 5).map((item) => <li key={item}>{item}</li>)}</ul>
                  <p style={{ color: "#675b31" }}>{task.humanReviewDisclaimer}</p>
                  <FeedbackForm
                    task={task}
                    systemOnHand={assessment?.systemOnHand ?? 0}
                    existing={feedback[task.taskId]}
                    onSaved={(record) => setFeedback((current) => ({ ...current, [record.taskId]: record }))}
                  />
                </article>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            <button style={{ ...button, background: "#dfe7e4" }} disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
            <button style={{ ...button, background: "#dfe7e4" }} disabled={page >= totalPages - 1} onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}>Next</button>
          </div>
        </section>
      )}
      {!analysis && (
        <section className="app-empty">
          <div>
            <span className="app-empty-icon">
              <FileUp size={25} aria-hidden="true" />
            </span>
            <h2>No analysis generated yet</h2>
            <p>
              Load the bundled demo or select all three required CSV files.
              Validation must pass before local analysis can begin.
            </p>
          </div>
        </section>
      )}
      <section className="app-card" style={{ marginTop: 18 }}>
        <h2>Recent local analysis history</h2>
        <p className="app-muted">
          Only file metadata and row counts are retained; raw uploaded records
          remain in browser memory and are not saved here.
        </p>
        {history.length === 0 ? (
          <p>No previous analysis runs are stored in this browser.</p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Source</th>
                  <th>Inventory as of</th>
                  <th>Rows</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.capturedAt}>
                    <td>{new Date(entry.capturedAt).toLocaleString()}</td>
                    <td>{entry.sourceLabel}</td>
                    <td>{entry.inventoryAsOf || "Unknown"}</td>
                    <td>
                      {entry.transactionRows} sales / {entry.inventoryRows} inventory /{" "}
                      {entry.productRows} products
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
