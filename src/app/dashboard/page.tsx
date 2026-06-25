import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  PackageSearch,
} from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../components/AppShell";
import { MetricLabel } from "../../components/MetricLabel";

const bars = [
  { label: "Mon", height: 34 },
  { label: "Tue", height: 48 },
  { label: "Wed", height: 42 },
  { label: "Thu", height: 67 },
  { label: "Fri", height: 58 },
  { label: "Sat", height: 76 },
  { label: "Sun", height: 51 },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">Bundled demonstration</p>
        <h1>Inventory attention dashboard</h1>
        <p>
          Review a static illustration of the exception workflow, then load the
          bundled data to generate current results locally in your browser.
        </p>
      </header>

      <section className="app-grid app-grid-4" aria-label="Demo summary">
        <article className="app-card">
          <MetricLabel description="A 0–100 explainable score based on sales gaps, demand, reported stock, and reconciliation signals.">
            Highest risk score
          </MetricLabel>
          <strong className="metric-value">82</strong>
          <span className="app-status app-status-high">
            <AlertTriangle size={12} aria-hidden="true" />
            High risk
          </span>
        </article>
        <article className="app-card">
          <span className="app-muted">Open exceptions</span>
          <strong className="metric-value">6</strong>
          <span className="app-status app-status-waiting">
            <ClipboardCheck size={12} aria-hidden="true" />
            Awaiting review
          </span>
        </article>
        <article className="app-card">
          <span className="app-muted">Human checks completed</span>
          <strong className="metric-value">14</strong>
          <span className="app-status app-status-success">
            <CheckCircle2 size={12} aria-hidden="true" />
            Confirmed
          </span>
        </article>
        <article className="app-card">
          <span className="app-muted">Demo data source</span>
          <strong className="metric-value">Local</strong>
          <span className="app-status app-status-low">
            <FileUp size={12} aria-hidden="true" />
            Bundled CSV
          </span>
        </article>
      </section>

      <section className="app-grid" style={{ gridTemplateColumns: "1.4fr 0.8fr", marginTop: 18 }}>
        <article className="app-card">
          <h2>Exceptions by day</h2>
          <p className="app-muted" id="chart-summary">
            Accessible summary: the illustrated weekly count peaks on Saturday
            and is lowest on Monday. This chart uses demonstration values.
          </p>
          <div
            className="app-chart"
            role="img"
            aria-labelledby="chart-title chart-summary"
          >
            <span id="chart-title" hidden>
              Demonstration exceptions by weekday
            </span>
            <div className="app-bars">
              {bars.map((bar) => (
                <div
                  className="app-bar"
                  key={bar.label}
                  style={{ height: `${bar.height}%` }}
                  title={`${bar.label}: illustrative value ${bar.height}`}
                >
                  <span>{bar.label}</span>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="app-card">
          <span className="app-status app-status-high">
            <AlertTriangle size={12} aria-hidden="true" />
            High risk · 82
          </span>
          <h2 style={{ marginTop: 18 }}>Likely inventory discrepancy</h2>
          <p className="app-muted">
            System stock shows 18 units, while no sales have been recorded for
            eight days against meaningful historical demand.
          </p>
          <p>
            <strong>Suggested action:</strong> Count the shelf and verify
            physical availability.
          </p>
          <Link className="app-button app-button-secondary" href="/exceptions">
            Review exceptions
          </Link>
        </article>
      </section>

      <section className="app-empty" style={{ marginTop: 18 }}>
        <div>
          <span className="app-empty-icon">
            <PackageSearch size={25} aria-hidden="true" />
          </span>
          <h2>Generate a fresh local analysis</h2>
          <p>
            Dashboard values above are clearly marked demonstrations. Load the
            bundled CSV files to calculate actual local results and human-review
            tasks.
          </p>
          <Link className="app-button" href="/data-upload">
            Open data workspace
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
