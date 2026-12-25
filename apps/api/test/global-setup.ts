import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import pg from "pg";
import { testDatabaseUrl } from "./test-db.js";

/** Creates the test database if needed and applies the migrations (once per run). */
export default async function setup() {
  const url = new URL(testDatabaseUrl());
  const db = url.pathname.replace(/^\//, "");
  const admin = new URL(url);
  admin.pathname = "/postgres";
  admin.search = "";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [db]);
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${db.replace(/"/g, '""')}"`);
  } finally {
    await client.end();
  }
  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "pipe",
  });
}
