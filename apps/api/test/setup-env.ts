import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { testDatabaseUrl } from "./test-db.js";

// Runs before each test file, before the app is imported: the app reads its settings from here.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.UPLOADS_DIR = mkdtempSync(path.join(tmpdir(), "po-test-uploads-"));
process.env.PHONE_LINK_FILE = path.join(process.env.UPLOADS_DIR, "no-phone.json");
process.env.GEMINI_API_KEY = "test-key-not-used"; // the AI provider is replaced by a fake
process.env.WORKER_ENABLED = "true";
process.env.WORKER_MIN_INTERVAL_MS = "0";
process.env.WORKER_POLL_MS = "100";
process.env.WORKER_MAX_ATTEMPTS = "1";
