import { AlertTriangle, FlaskConical } from "lucide-react";

import { AppShell } from "../../components/AppShell";
import { MetricLabel } from "../../components/MetricLabel";
import evaluation from "../../../public/demo/evaluation_summary.json";

const labels: Record<keyof typeof evaluation.metrics, string> = {
  precisionAt10: "Precision@10",
  recall: "Recall",
  rootCauseClassificationAccuracy: "Root-cause classification accuracy",
  meanRiskScoreTrueIssues: "Mean risk score — true injected issues",
  meanRiskScoreNonIssueRecords: "Mean risk score — non-issue records",
  taskRecommendationAccuracy: "Task recommendation accuracy",
};

const descriptions: Record<keyof typeof evaluation.metrics, string> = {
  precisionAt10:
    "The share of the ten highest-ranked records that match synthetic injected issues.",
  recall:
    "The share of all synthetic injected issues surfaced by the current alert threshold.",
  rootCauseClassificationAccuracy:
    "The share of synthetic events assigned the expected deterministic diagnosis.",
  meanRiskScoreTrueIssues:
    "The average 0–100 risk score for records containing synthetic injected issues.",
  meanRiskScoreNonIssueRecords:
    "The average 0–100 risk score for synthetic records without an injected issue.",
  taskRecommendationAccuracy:
    "The share of synthetic events assigned the expected human-review action.",
};

function displayMetric(
  key: keyof typeof evaluation.metrics,
  value: number,
): string {
  return key.startsWith("meanRiskScore")
    ? value.toFixed(1)
    : `${(value * 100).toFixed(1)}%`;
}

export default function MethodologyPage() {
  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">Transparent analytics</p>
        <h1>Methodology</h1>
        <p>
          ShelfSignal uses deterministic demand, inventory-ledger, reconciliation,
          and basket-association signals to support human review.
        </p>
      </header>

      <section className="app-grid app-grid-3" aria-label="Method principles">
        <article className="app-card">
          <h2>Explainable inputs</h2>
          <p className="app-muted">
            Scores use readable signals including no-sale duration, historical
            demand, reported stock, and ledger mismatch.
          </p>
        </article>
        <article className="app-card">
          <h2>Deterministic rules</h2>
          <p className="app-muted">
            Diagnoses and task recommendations follow documented rule ordering,
            rather than an opaque remote model.
          </p>
        </article>
        <article className="app-card">
          <h2>Human confirmation</h2>
          <p className="app-muted">
            Alerts are likely exceptions, not confirmed physical observations or
            automatic stock corrections.
          </p>
        </article>
      </section>

      <section aria-labelledby="evaluation-heading" style={{ marginTop: 48 }}>
        <p className="app-eyebrow">Synthetic evaluation</p>
        <h2 id="evaluation-heading" style={{ fontSize: 30, marginBottom: 10 }}>
          Current benchmark
        </h2>
        <p className="app-muted" style={{ maxWidth: 720, lineHeight: 1.65 }}>
          Aggregate results across {evaluation.evaluationDataset.injectedEventCount}{" "}
          synthetic events. These values assess the prototype’s current rule
          behavior, not retailer outcomes.
        </p>
        <div className="app-grid app-grid-3" style={{ marginTop: 22 }}>
          {Object.entries(evaluation.metrics).map(([rawKey, value]) => {
            const key = rawKey as keyof typeof evaluation.metrics;
            return (
              <article className="app-card" key={key}>
                <MetricLabel description={descriptions[key]}>
                  {labels[key]}
                </MetricLabel>
                <strong className="metric-value">
                  {displayMetric(key, value)}
                </strong>
              </article>
            );
          })}
        </div>
        <p className="app-note" style={{ marginTop: 20 }}>
          <FlaskConical size={15} aria-hidden="true" /> {evaluation.disclaimer}
        </p>
        <p className="app-note" style={{ marginTop: 12 }}>
          <AlertTriangle size={15} aria-hidden="true" /> ShelfSignal does not
          connect to a live ERP, monitor cameras, detect theft, or update
          inventory automatically.
        </p>
      </section>
    </AppShell>
  );
}
