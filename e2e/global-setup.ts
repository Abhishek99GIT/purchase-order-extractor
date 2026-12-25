import { existsSync } from "node:fs";
import type { FullConfig } from "@playwright/test";
import pg from "pg";

/** Fixed ids for the seeded approved POs (valid UUIDs, easy to spot). */
export const SEED = {
  a: "e2e00000-0000-4000-8000-000000000001",
  b: "e2e00000-0000-4000-8000-000000000002",
  c: "e2e00000-0000-4000-8000-000000000003",
};
export const SEED_LABEL = "E2E-seed";

function databaseUrl(): string {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.DATABASE_URL) throw new Error("Set E2E_DATABASE_URL (or DATABASE_URL in .env)");
  return process.env.DATABASE_URL.replace(/\?.*$/, "");
}

async function waitForApp(baseURL: string) {
  const end = Date.now() + 60_000;
  for (;;) {
    try {
      if ((await fetch(`${baseURL}/api/health`)).ok) return;
    } catch {
      // not up yet
    }
    if (Date.now() > end) throw new Error(`The app is not running at ${baseURL} (start it first)`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** Every PO a test made ("E2E-" label), deleted through the API so its photos go too. */
async function removeTestData(db: pg.Client, baseURL: string) {
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM "PurchaseOrder" WHERE label LIKE 'E2E-%'`);
  for (const { id } of rows) await fetch(`${baseURL}/api/pos/${id}`, { method: "DELETE" });
  await db.query(`DELETE FROM "PurchaseOrder" WHERE label LIKE 'E2E-%'`); // anything the API refused
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!;
  await waitForApp(baseURL);
  const db = new pg.Client({ connectionString: databaseUrl() });
  await db.connect();
  await removeTestData(db, baseURL); // left over from an interrupted run

  // Three approved POs (approving needs the AI otherwise). C has no total: it sorts last.
  const seeds: [string, string, string | null, string][] = [
    [SEED.a, "E2E-A100", "500", "Zeta Traders"],
    [SEED.b, "E2E-B200", "150000", "Alpha Supplies"],
    [SEED.c, "E2E-C300", null, "Mid Corp"],
  ];
  for (const [id, poNumber, total, vendor] of seeds) {
    await db.query(
      `INSERT INTO "PurchaseOrder" (id, status, label, "poNumber", "orderDate", year, currency, "vendorName",
         "buyerName", "headerAmount", "subTotal", "updatedAt", "approvedAt")
       VALUES ($1, 'APPROVED', $2, $3, '2026-01-15', 2026, 'INR', $4, 'Example Buyer', $5, $5, now(), now())`,
      [id, SEED_LABEL, poNumber, vendor, total],
    );
    await db.query(
      `INSERT INTO "LineItem" (id, "poId", position, description, quantity, "unitPrice", "lineTotal", flags)
       VALUES (gen_random_uuid(), $1, 0, 'Test item', 1, $2, $2, '{}')`,
      [id, total],
    );
  }
  await db.end();

  return async () => {
    const cleanup = new pg.Client({ connectionString: databaseUrl() });
    await cleanup.connect();
    await removeTestData(cleanup, baseURL);
    await cleanup.end();
  };
}
