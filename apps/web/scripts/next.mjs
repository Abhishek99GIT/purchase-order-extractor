/**
 * Runs the Next.js CLI. If the native SWC compiler cannot load (e.g. Windows Smart App Control
 * blocks the unsigned .node binary), it switches to the WebAssembly compiler and the Webpack
 * bundler (Turbopack needs the native binary). On Linux/Docker the native path is used.
 *
 * Usage: node scripts/next.mjs <dev|build|start|typegen> [...args]
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: process.env.NEXT_TELEMETRY_DISABLED ?? "1" };

function nativeSwcLoads() {
  const pkg = { win32: "@next/swc-win32-x64-msvc", linux: "@next/swc-linux-x64-gnu", darwin: "@next/swc-darwin-arm64" }[process.platform];
  if (!pkg) return false;
  try {
    require(pkg);
    return true;
  } catch {
    return false;
  }
}

if (!nativeSwcLoads() && !env.NEXT_TEST_WASM_DIR) {
  try {
    // Next's loader accepts an explicit WASM build directory via this (unstable) variable.
    env.NEXT_TEST_WASM_DIR = path.dirname(require.resolve("@next/swc-wasm-nodejs/wasm.js"));
    if ((args[0] === "dev" || args[0] === "build") && !args.includes("--webpack")) args.push("--webpack");
    console.warn("[next.mjs] Native SWC blocked or missing: using the WebAssembly compiler with Webpack.");
  } catch {
    console.warn("[next.mjs] Native SWC unavailable and @next/swc-wasm-nodejs not installed.");
  }
}

const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, ...args], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 1));
