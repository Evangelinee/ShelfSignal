"use client";

import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/exceptions", label: "Exceptions" },
  { href: "/association-rules", label: "Basket insights" },
  { href: "/methodology", label: "Methodology" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link className="app-brand" href="/" aria-label="ShelfSignal home">
            <span className="app-brand-mark" aria-hidden="true">
              <Store size={18} />
            </span>
            ShelfSignal
          </Link>
          <nav className="app-nav" aria-label="Application navigation">
            {links.map((link) => (
              <Link
                aria-current={pathname === link.href ? "page" : undefined}
                href={link.href}
                key={link.href}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <Link className="app-header-action" href="/data-upload">
            Data workspace
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
