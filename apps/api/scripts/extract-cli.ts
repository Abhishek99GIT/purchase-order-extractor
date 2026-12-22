/**
 * Usage: npm run extract -- <folder-of-page-images> [--reverse]
 * Prints the validated extraction and review reasons for ONE purchase order.
 * Needs GEMINI_API_KEY (and optionally GEMINI_MODEL) in the repo-root .env.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { validateExtraction } from "../src/modules/extraction/extraction.validation.js";
import { BadOutputError } from "../src/modules/extraction/providers/extraction-provider.interface.js";
import { GeminiProvider } from "../src/modules/extraction/providers/gemini.provider.js";
import { processPageImage } from "../src/modules/images/image-processing.js";

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith("--"));
if (!folder) {
  console.error("Usage: npm run extract -- <folder> [--reverse]");
  process.exit(1);
}
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("GEMINI_API_KEY is not set");
  process.exit(1);
}
// Dev default: fast and cheap. Before the real 500 POs, compare with gemini-helium, which flagged a
// faded sub-total that flash-lite silently filled in (2026-12-20 spike; see CLAUDE.md).
const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

const files = (await readdir(folder)).filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f)).sort();
if (args.includes("--reverse")) files.reverse();
if (files.length === 0) {
  console.error(`No images in ${folder}`);
  process.exit(1);
}

const pages = [];
for (const f of files) {
  const img = await processPageImage(await readFile(path.join(folder, f)));
  console.error(`page ${f}: ${img.width}x${img.height}, ${Math.round(img.data.length / 1024)} KB, sharpness ${img.sharpness}`);
  pages.push({ data: img.data, mimeType: "image/jpeg" as const });
}

const started = Date.now();
try {
  const { extraction } = await new GeminiProvider({ apiKey, model }).extract(pages);
  const check = validateExtraction(extraction);
  console.log(JSON.stringify({ model, seconds: (Date.now() - started) / 1000, extraction, check }, null, 2));
} catch (err) {
  console.error(`${(err as Error).name}: ${(err as Error).message}`);
  if (err instanceof BadOutputError && err.raw) console.error("raw output:", err.raw.slice(0, 2000));
  // exitCode, not process.exit(): exiting while sharp's native threads close crashes libuv on Windows.
  process.exitCode = 2;
}
