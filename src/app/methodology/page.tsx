import evaluation from "../../../public/demo/evaluation_summary.json";

const labels: Record<keyof typeof evaluation.metrics, string> = {
  precisionAt10: "Precision@10",
  recall: "Recall",
  rootCauseClassificationAccuracy: "Root-cause classification accuracy",
  meanRiskScoreTrueIssues: "Mean risk score — true injected issues",
  meanRiskScoreNonIssueRecords: "Mean risk score — non-issue records",
  taskRecommendationAccuracy: "Task recommendation accuracy",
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
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "48px 24px" }}>
      <a href="/" style={{ color: "#116149" }}>
        ← ShelfSignal
      </a>
      <h1>Methodology</h1>
      <p style={{ lineHeight: 1.6 }}>
        ShelfSignal uses deterministic demand, inventory-ledger, and
        reconciliation signals. Alerts support human review and do not represent
        confirmed physical shelf observations.
      </p>

      <section aria-labelledby="evaluation-heading" style={{ marginTop: 40 }}>
        <h2 id="evaluation-heading">Evaluation</h2>
        <p>
          Aggregate results across {evaluation.evaluationDataset.injectedEventCount}{" "}
          synthetic events. Individual hidden events are not included in the
          deployed application.
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 16,
          }}
        >
          {Object.entries(evaluation.metrics).map(([rawKey, value]) => {
            const key = rawKey as keyof typeof evaluation.metrics;
            return (
              <article
                key={key}
                style={{
                  padding: 20,
                  border: "1px solid #dfe5e2",
                  borderRadius: 12,
                  background: "white",
                }}
              >
                <p style={{ margin: 0, color: "#5e6d67" }}>{labels[key]}</p>
                <strong style={{ display: "block", fontSize: 30, marginTop: 8 }}>
                  {displayMetric(key, value)}
                </strong>
              </article>
            );
          })}
        </div>
        <p
          style={{
            marginTop: 20,
            padding: 16,
            background: "#fff7dc",
            borderRadius: 8,
          }}
        >
          {evaluation.disclaimer}
        </p>
      </section>
    </main>
  );
}
