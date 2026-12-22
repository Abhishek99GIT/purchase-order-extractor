/**
 * Side-effect module: must be the FIRST import of every entry point (main.ts, scripts).
 * Loads the repo-root .env (or ENV_FILE) into process.env before other modules evaluate.
 * Real environment variables (e.g. from Docker) win over the file.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { config } from "dotenv";

const file = path.resolve(process.env.ENV_FILE ?? "../../.env");
if (existsSync(file)) config({ path: file, quiet: true, override: false });
