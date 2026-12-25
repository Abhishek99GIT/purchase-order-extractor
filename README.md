# PO Extraction Tool

[![CI](https://github.com/Abhishek99GIT/purchase-order-extractor/actions/workflows/ci.yml/badge.svg)](https://github.com/Abhishek99GIT/purchase-order-extractor/actions/workflows/ci.yml)

Turn phone photos of purchase orders into clean, searchable data.

Take photos of a PO's pages, the app reads them with Google Gemini, you check and correct the result,
approve it, and then search, filter and export everything to Excel or CSV. Built for a small business
digitising a few hundred paper POs in different layouts, often photographed skewed or blurry.

## Features

- **Upload** 1-20 photos per PO, any page order. Duplicate and blurry photos are warned about.
- **AI extraction** (Gemini, structured JSON output): PO number, date, buyer, vendor, currency, line items, totals.
  Values that can't be read stay empty instead of being guessed; handwriting is kept apart from printed data.
- **Checks** on every read: quantity x unit price = line total, lines add up to the sub-total, sub-total vs
  total, printed text vs extracted number, duplicate PO numbers. Anything suspicious is shown as a plain warning.
- **Review screen**: photos next to editable fields and a line-item grid, then Approve.
- **Search and export**: by PO number or product, by year; Excel (real numbers) or CSV.
- **Simple for a non-technical user**: no internal statuses on screen, a guard against leaving a half-added PO,
  plain-language error messages, one-click start / stop / backup / update scripts.

## Tech

| | |
|---|---|
| API | NestJS 12 (feature modules, Zod DTOs), Prisma 7, PostgreSQL 18 |
| Extraction | `@google/genai` Interactions API, JSON-schema output, retry/backoff with quota handling |
| Jobs | DB-backed worker queue (`FOR UPDATE SKIP LOCKED`), no extra queue service |
| Web | Next.js 16 (App Router), React 19, MUI 9, AG Grid, TanStack Query |
| Images | sharp (auto-rotate, resize, blur score), stored on disk |
| Packaging | Docker Compose (db + api + web), Windows batch scripts |
| Tests | Vitest |

Money is handled as exact decimals end to end (Prisma `Decimal`, BigInt arithmetic), never floating point.

## Run it (Windows)

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Git for Windows](https://git-scm.com/download/win)
and a [Gemini API key](https://aistudio.google.com/apikey).

```bat
git clone https://github.com/Abhishek99GIT/purchase-order-extractor.git
cd purchase-order-extractor
setup.bat
```

`setup.bat` creates `.env` (Notepad opens: paste the key after `GEMINI_API_KEY=`), builds the app and
opens http://127.0.0.1:3000. After that:

| Script | What it does |
|---|---|
| `start.bat` | Start the app (rebuilds only if the code changed) |
| `stop.bat` / `restart.bat` | Stop / restart it; data is kept |
| `update.bat` | Backup, download the latest version, restart |
| `backup.bat` | Save the database and photos to `data\backups\<date_time>` |
| `restore.bat <name>` | Replace everything with a backup |
| `phone-link.bat` | Show the Wi-Fi name and link for phones; offers to turn phone access on |
| `logs.bat` | Save the last 2 days of app messages to `data\logs\` (to send for help) |

The app has no login. It only listens on the PC itself unless `WEB_BIND=0.0.0.0` is set in `.env`
(then phones on the same Wi-Fi can open `http://<PC IP>:3000`; use that on a trusted network only).
**Open on phone** in the app shows the Wi-Fi name, the link and a QR code. The PC's address changes
from one Wi-Fi to another, so `start.bat` notes it each time, and `setup.bat` adds a Windows task that
notes it again whenever the PC joins a network (`phone-link.bat install` adds it later).

**Privacy:** on Gemini's free tier, Google may use uploaded content to improve its products.
Use a paid (billed) API key for real business documents.

## Development

```bat
npm ci
dev.bat            :: database in Docker, API + Next dev server in their own windows
npm test           :: unit tests
npm run test:int   :: API integration tests (real Postgres, separate _test database, fake AI)
npm run e2e        :: browser tests (Playwright) against the running app
npm run typecheck
npm run lint
```

Layout: `apps/api` (NestJS, `src/modules/<feature>`), `apps/web` (Next.js), `packages/shared`
(money parsing, request schemas and response types used by both; the API checks at compile time
that its responses match). CI (GitHub Actions) runs all of the above on every push.
See `CLAUDE.md` for architecture notes.
