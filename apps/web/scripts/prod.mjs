/**
 * Production web server: builds only when the code changed since the last build, then starts.
 * The build is slow on this machine (WebAssembly compiler), so skipping it when nothing changed
 * keeps start.bat fast. Dev builds live in .next/dev, so this never clashes with `npm run web:dev`.
 *
 * Usage: node scripts/prod.mjs [--rebuild]
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const launcher = path.join(root, "scripts", "next.mjs");
const tscBin = createRequire(import.meta.url).resolve("typescript/bin/tsc");

/** Newest modification time under the given files/folders (0 if missing). */
function newestMtime(entries) {
  let newest = 0;
  const visit = (p) => {
    let st;
    try {
      st = statSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) for (const name of readdirSync(p)) visit(path.join(p, name));
    else newest = Math.max(newest, st.mtimeMs);
  };
  for (const e of entries) visit(path.join(root, e));
  return newest;
}

function run(args) {
  const r = spawnSync(process.execPath, [launcher, ...args], { cwd: root, stdio: "inherit" });
  return r.status ?? 1;
}

const built = newestMtime([".next/BUILD_ID"]);
const source = newestMtime(["src", "public", "next.config.ts", "package.json", "tsconfig.json", "../../package-lock.json", "../../packages/shared/src"]);

if (process.argv.includes("--rebuild") || built === 0 || source > built) {
  console.log(built === 0 ? "[prod] No production build yet: building (takes a few minutes)..." : "[prod] Code changed since the last build: rebuilding (takes a few minutes)...");
  // The web app imports the compiled shared package (packages/shared/dist): build it first.
  const shared = spawnSync(process.execPath, [tscBin, "-p", "../../packages/shared"], { cwd: root, stdio: "inherit" });
  if (shared.status !== 0) process.exit(shared.status ?? 1);
  const code = run(["build"]);
  if (code !== 0) {
    console.error("[prod] Build failed; see the messages above.");
    process.exit(code);
  }
} else {
  console.log("[prod] Production build is up to date.");
}

process.exit(run(["start", "-H", "127.0.0.1"]));
