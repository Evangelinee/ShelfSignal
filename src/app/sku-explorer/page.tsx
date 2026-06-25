import { Search } from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../components/AppShell";

export default function SkuExplorerPage() {
  return (
    <AppShell>
      <header className="app-page-header">
        <p className="app-eyebrow">SKU investigation</p>
        <h1>SKU explorer</h1>
        <p>
          Inspect one product’s sales, inventory, and association context after
          a local analysis has created validated results.
        </p>
      </header>

      <section className="app-empty">
        <div>
          <span className="app-empty-icon">
            <Search size={25} aria-hidden="true" />
          </span>
          <h2>No SKU selected</h2>
          <p>
            This static route has no generated dataset in memory. Start in the
            data workspace, then use the resulting exception details to inspect
            a SKU.
          </p>
          <Link className="app-button" href="/data-upload">
            Load demo data
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
