import type { ReactNode } from "react";

import "./globals.css";

export const metadata = {
  title: "ShelfSignal",
  description: "Local-first inventory discrepancy analysis demo",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
