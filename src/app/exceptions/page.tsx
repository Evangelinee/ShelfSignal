import { AlertTriangle, ClipboardCheck, FileSearch } from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../components/AppShell";
import { MetricLabel } from "../../components/MetricLabel";

export default function ExceptionsPage() {
  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">Human review queue</p>
        <h1>Inventory exceptions</h1>
        <p>
          Prioritise likely discrepancies from explainable signals; no stock
          record is changed until staff verify the physical situation.
        </p>
      </header>

      <div className="data-table-wrap">
        <table className="data-table">
          <caption style={{ padding: 16, textAlign: "left" }}>
            Illustrative exception rows. Run the local analysis for generated
            results.
          </caption>
          <thead>
            <tr>
              <th>Exception</th>
              <th>Store / SKU</th>
              <th>
                <MetricLabel description="A 0–100 score combining sales-gap, demand, inventory-presence, reconciliation, and backroom signals.">
                  Risk score
                </MetricLabel>
              </th>
              <th>Status</th>
              <th>Human action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Likely inventory discrepancy</strong></td>
              <td>Downtown / SKU-1048</td>
              <td>82 / 100</td>
              <td>
                <span className="app-status app-status-high">
                  <AlertTriangle size={12} aria-hidden="true" />
                  High risk
                </span>
              </td>
              <td>Count shelf</td>
            </tr>
            <tr>
              <td><strong>Likely backroom misallocation</strong></td>
              <td>Riverside / SKU-2231</td>
              <td>68 / 100</td>
              <td>
                <span className="app-status app-status-waiting">
                  <ClipboardCheck size={12} aria-hidden="true" />
                  Awaiting count
                </span>
              </td>
              <td>Check backroom</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="app-empty" style={{ marginTop: 18 }}>
        <div>
          <span className="app-empty-icon">
            <FileSearch size={25} aria-hidden="true" />
          </span>
          <h2>No generated queue in this static view</h2>
          <p>
            The rows above demonstrate the information design. Load valid data
            in the local workspace to produce a review queue from current input.
          </p>
          <Link className="app-button" href="/data-upload">
            Generate local exceptions
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
