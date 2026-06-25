import { Info, PackageSearch } from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../components/AppShell";
import { MetricLabel } from "../../components/MetricLabel";

export default function AssociationRulesPage() {
  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">FP-Growth context</p>
        <h1>Basket insights</h1>
        <p>
          Explore products that frequently appear in the same basket; these are
          associations for review context, not claims that one item causes another.
        </p>
      </header>

      <p className="app-note">
        <Info size={15} aria-hidden="true" /> Demonstration rules below use a
        small illustrative basket set. Support, confidence, and lift are
        descriptive association measures.
      </p>

      <div className="data-table-wrap" style={{ marginTop: 18 }}>
        <table className="data-table">
          <caption style={{ padding: 16, textAlign: "left" }}>
            Illustrative product associations
          </caption>
          <thead>
            <tr>
              <th>Rule</th>
              <th>
                <MetricLabel description="The share of all baskets containing both the antecedent and consequent.">
                  Support
                </MetricLabel>
              </th>
              <th>
                <MetricLabel description="Among baskets containing the antecedent, the share that also contain the consequent.">
                  Confidence
                </MetricLabel>
              </th>
              <th>
                <MetricLabel description="How much more often the items occur together than expected if their basket appearances were independent.">
                  Lift
                </MetricLabel>
              </th>
              <th>Interpretation</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Tea → Biscuits</strong></td>
              <td>50%</td>
              <td>75%</td>
              <td>1.50×</td>
              <td>Positive basket association</td>
            </tr>
            <tr>
              <td><strong>Biscuits → Tea</strong></td>
              <td>50%</td>
              <td>100%</td>
              <td>1.50×</td>
              <td>Positive basket association</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="app-empty" style={{ marginTop: 18 }}>
        <div>
          <span className="app-empty-icon">
            <PackageSearch size={25} aria-hidden="true" />
          </span>
          <h2>Calculate rules from bundled data</h2>
          <p>
            Use the data workspace to run FP-Growth locally and attach related
            product context to generated inventory alerts.
          </p>
          <Link className="app-button" href="/data-upload">
            Open data workspace
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
