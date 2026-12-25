"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { logClientError } from "@/lib/api/client";

/**
 * Last resort when even the app frame (header, theme) crashes. It replaces the root layout, so it
 * has its own <html>/<body> and inline styles only (no MUI theme here).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    logClientError("global", error);
  }, [error]);

  const button = {
    padding: "10px 18px",
    borderRadius: 8,
    border: "1px solid #1e5aa8",
    fontSize: 15,
    cursor: "pointer",
    textDecoration: "none",
  } as const;

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: '"Segoe UI", Roboto, Arial, sans-serif', background: "#f4f6fa" }}>
        <title>Something went wrong</title>
        <div style={{ maxWidth: 520, margin: "80px auto", padding: 32, background: "#fff", borderRadius: 12, textAlign: "center" }}>
          <h2 style={{ margin: "0 0 12px" }}>Something went wrong</h2>
          <p style={{ color: "#555", margin: "0 0 24px" }}>
            Your saved purchase orders are safe. Try again, or reload the app.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button style={{ ...button, background: "#1e5aa8", color: "#fff" }} onClick={() => retry()}>
              Try again
            </button>
            {/* A full page load on purpose: the app frame itself crashed, so client navigation can't be trusted. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a style={{ ...button, background: "#fff", color: "#1e5aa8" }} href="/">
              Reload the app
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
