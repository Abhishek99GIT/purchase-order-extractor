# PO Extraction Tool

Upload phone photos of purchase orders -> Gemini extracts the data -> review/edit/approve -> search, filter, export (CSV/Excel). Single user, localhost, **no auth** (add later if needed). Plan phases: P0 spike, P1 foundations, P2 upload, P3 worker, P4 UI, P5 export/bulk import, P6 Docker packaging (all built; GHCR images not done).

## Architecture
- `apps/api` (NestJS 12, ESM): MVC with **feature modules** in `src/modules/<feature>/` (`*.controller.ts` HTTP only, `*.service.ts` logic, `*.module.ts`, `dto/` Zod schemas). Infrastructure in `src/infra/` (prisma, storage). Controllers never call Prisma or AI SDKs.
  - `extraction/`: `ExtractionProvider` interface + `GeminiProvider`, prompt, Zod schema, validation (BigInt decimal checks), retry policy, **DB-backed worker** (no pg-boss: `PurchaseOrder.status` is the queue, claimed with `FOR UPDATE SKIP LOCKED`).
  - `purchase-orders/`: CRUD, status machine (`po-status.ts`), shared filters (`po-filters.ts`), duplicate check.
  - `pages/`: upload (content-sniffed via sharp, sha256 duplicate warning, blur score, 240 px thumbnail saved at upload as `Page.thumbKey`; older pages get one on first request), reorder, delete, image streaming (`?variant=page|original|thumb`).
  - `export/`: CSV (BOM, formula-injection guard) and XLSX (exceljs, real numbers).
  - Images on disk under `UPLOADS_DIR` (`originals/` + processed `pages/`), relative keys in DB.
- `apps/web` (Next.js 16, App Router, Cache Components on): **MUI 9** components, **AG Grid 37** tables (`components/grid/data-grid.tsx` registers modules + theme), **TanStack Query** for all server state (`lib/api/client.ts` typed client, `lib/api/query-keys.ts`, hooks in `hooks/`). `/api/*` is rewritten to the NestJS API (one origin).
- `packages/shared` (`@po/shared`): code both apps use. `decimal.ts` (strict `parseAmount`, BigInt millionths), `po.ts` (Zod request schemas, status/sort lists, JSON response types). Compiled to `dist/` (apps import the build; `build`/`dev`/`typecheck`/`test` scripts build it first, ~1 s). The API re-exports the schemas in `dto/purchase-order.dto.ts` (with a compile-time check that the status lists equal the Prisma enums) and `src/api-contract.ts` checks at compile time that its real responses fit the shared response types. Web `lib/api/types.ts` just re-exports it.
- Tests: unit `*.spec.ts` next to code (vitest; api `vitest.config.ts` = `src/**` only). API integration `apps/api/test/*.int.spec.ts` (`npm run test:int`): real Nest app + real Postgres in a separate `<db>_test` database (refuses other names, created and migrated by `test/global-setup.ts`), AI replaced by `FakeProvider` (`test/harness.ts`). Browser tests `e2e/` (Playwright, `npm run e2e`) against a running app; they seed approved POs labelled `E2E-seed` straight into the DB and delete every `E2E-*` PO afterwards. Locally they use the installed Chrome; tracing is off on Windows (it crashed the runner on exit).
- CI: `.github/workflows/ci.yml`: typecheck, lint, unit + integration tests (Postgres service), and the browser tests against the Docker app.

## UI flow (user is not technical)
- Never show internal statuses in the UI. The list (and default export) shows **APPROVED POs only**; a PO is "being added" until approved.
- Adding: New PO -> photos -> Read PO -> spinner -> check/edit -> Approve (PATCH with `approve: true`: saves and approves in one step) -> back to list.
- Leaving while adding (header links, All POs, browser Back, tab close) is caught by `components/leave-guard.tsx`: "Continue with this PO" or "Discard PO" (deletes it). Approved PO with unsaved edits: "Keep editing" / "Discard changes". Approved PO edits are kept only via "Save & approve".
- Reading fails: `PurchaseOrder.failureKind` (QUOTA/UNREADABLE/SERVICE/CONNECTION) is shown in plain words; OK deletes the PO. Quota also shows when the worker is paused (`/status` `worker.pauseKind`).
- `PoCleanupService` (hourly, API process only) deletes never-approved, non-imported POs idle > 24 h. Bulk-imported POs (`imported = true`) are kept but have **no review screen yet**.

## Rules
- Pin exact versions (`npm i -E`). Read installed types/README and official docs before using a library; never code from memory. Next.js docs are in `node_modules/next/dist/docs/`.
- A phase is done only when its check has been run and passed. Write "unverified" for anything not checked.
- Money: decimal strings / Prisma `Decimal` / BigInt millionths. Never JS floats.
- Gemini: `@google/genai` Interactions API (`ai.interactions.create`), `response_format` JSON schema, always `store: false`. Skill: `.agents/skills/gemini-api-dev`.
- Privacy: free Gemini tier only for fake POs and the approved samples in `data/samples/`. Real POs need a paid key. `data/` and `.env` are never committed.
- Entry points import `src/config/load-env.ts` FIRST (ESM evaluates imports in order; module-level code reads env).
- MUI 9: no system props on Stack/Typography (`alignItems`, `fontWeight`, ...): use `sx`. `DeleteOutline` icon is `DeleteOutlineOutlined`.
- Next.js 16 + Cache Components: `useSearchParams` and awaited `params` must sit inside `<Suspense>`.

## Versions
TypeScript **5.9.3 everywhere** (TS 7 has no JS API: typescript-eslint breaks; root devDependency pins it). NestJS 12.7.3, Prisma 7.10.1 (+ `@prisma/adapter-pg`, generator `prisma-client` -> `src/generated/prisma`, not the 8 RC), Postgres 18 (Docker, localhost:5433), Next 16.5.3, React 19.3.1, MUI 9.6.0, AG Grid 37.0.0, TanStack Query 5.108.9, @google/genai 3.12.0, zod 4.6.7, sharp 0.35.6, exceljs 4.4.0, vitest 5.1.2.

## This machine (Windows)
- Smart App Control blocks Next's unsigned native SWC binary. `apps/web/scripts/next.mjs` detects this and uses `@next/swc-wasm-nodejs` + Webpack (via `NEXT_TEST_WASM_DIR`). Native/Turbopack is used where allowed (Linux/Docker).
- `process.exit()` while sharp threads close crashes libuv: set `process.exitCode` instead.

## Running (repo root, Windows)
- **Docker (normal use, the end user's PC):** `setup.bat` (first time: .env + key, build, start), `start.bat` (`docker compose up -d --build --wait`, opens browser), `stop.bat`, `restart.bat`, `backup.bat` (pg_dump + photos to `data\backups\<stamp>`), `restore.bat <stamp>`. Images: `apps/api/Dockerfile` (migrate deploy on start via `docker-entrypoint.sh`), `apps/web/Dockerfile` (standalone, native SWC on Linux, `API_ORIGIN` build arg). API port is not published; web on `${WEB_BIND:-127.0.0.1}:3000` (`WEB_BIND=0.0.0.0` in `.env` opens it to the Wi-Fi: no login, so home network only).
- **Phone link:** `phone-link.ps1` (via `phone-link.bat`, `start.bat -Quiet`, and a Scheduled Task from `setup.bat`/`phone-link.bat install` on logon + NetworkProfile event 10000) writes `data/network/phone.json` (SSID, IPv4 of the adapter with a gateway, network category, WEB_BIND). Mounted read-only into api (`PHONE_LINK_FILE`), served at `GET /api/phone-link`, shown by `components/phone-link-dialog.tsx` (QR via `qrcode`). Scheduled Task registration is unverified.
- **Logs:** compose caps json-file logs (3 x 10 MB per service), `NO_COLOR=1` on api. `logs.bat` saves 48 h to `data\logs\`. Logs are lost when a container is recreated (rebuild/update). API logs failed/slow/changing requests (`common/request-log.ts`); browser errors are POSTed to `/api/client-log` and logged as `[Browser]`.
- **Development:** `dev.bat` (db in Docker, API + `next dev` in windows, stops the Docker api/web first) and `dev-stop.bat`. Use this while changing code; production rebuilds are slow here.

## Commands (repo root)
- `npm run db:up` start Postgres; `npm run api` build + start API on 127.0.0.1:4000 (worker included); `npm run web` production web (builds if code changed, `apps/web/scripts/prod.mjs`); `npm run web:dev` dev server; UI on http://127.0.0.1:3000
- `npm test` (unit), `npm run test:int` (API + test DB; db must be up), `npm run e2e` (browser; app must be running), `npm run typecheck`, `npm run lint`
- `npm run import -- <folder>` bulk import (each subfolder = one PO; resumable by folder name = PO label). Needs `npm run build -w @po/api` first.
- apps/api: `npm run prisma:migrate`, `npm run extract -- <folder>` (CLI test), `npm run synthetic` (fictional test POs into data/samples-synthetic)

## Findings
- gemini-3.5-flash-lite (dev default) filled in a faded sub-total ("?1,000.00" printed) as 20000.00; gemini-helium flagged it. Compare both on the real sample set before the 500.
- Daily-vs-per-minute 429 mapping in `gemini.provider.ts` is unverified against a real quota error. A 404 (bad model) maps to permanent FAILED (verified).
- Phone upload: `page-uploader.tsx` shows "Take photo" (`capture="environment"`, one per tap) + "Choose from gallery" on touch screens (`pointer: coarse`), "Choose photos" + drop on computers. `accept="image/*"` so phones show all photos. HEIC can't be decoded (sharp prebuilt has AVIF only, no HEVC): the API returns a plain message. Real-phone camera behaviour verified only in emulation.
- Back to the list after opening a PO showed AG Grid's "Loading..." forever: Next keeps visited routes in a hidden React `<Activity>`, and AG Grid rebuilds from its first-render props when shown again. `data-grid.tsx` remounts the grid (key) after it was hidden. Verified in Chrome.
- UI states: `lib/api/errors.ts` `friendlyError` (plain words per status; 0 = can't connect), `app/error.tsx` + `global-error.tsx` (error.tsx not triggered in a test yet), `ConfirmDialog` awaits async `onConfirm` and shows errors, banner re-checks every 10 s and refetches failed queries when back online.
- Amounts are parsed strictly (`parseAmount`, same code in api `extraction.validation.ts` and web `lib/decimal.ts`; `parse-amount.spec.ts` tests both): proper thousands groups, currency mark before/after, "/-"; letters inside ("2O000") and "1.000,50" are refused. The old parser stripped every non-digit.
- The PO list sorts on the server (`sort`/`dir` query, `buildPoOrderBy` in `po-filters.ts`, also used by exports); the grid's comparator returns 0 so it only shows the arrow. Sorting in the browser only sorted the visible page.
- Blur warning threshold (`LOW_SHARPNESS` = 60) is a guess; tune on real photos.
- Phones (below MUI `md`): the PO list is a card list and line items are small forms (`useMediaQuery`); AG Grid only on wide screens, with `domLayout="autoHeight"`. The editor header (Approve) is sticky. Editor fields keep raw text while typing and trim on save (trimming on each keystroke made a trailing space untypeable).
