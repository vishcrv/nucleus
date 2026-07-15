<p align="center">
  <img src="assets/nucleus-logo.png" alt="Nucleus" width="96" />
</p>

<h1 align="center">Nucleus</h1>

<p align="center">
  Save a link, get it auto-sorted. A personal, single-user tool for capturing URLs
  (Instagram, YouTube, X, or any web page) and letting an LLM file them into your own
  content "spaces" — no manual tagging required.
</p>

---

## What it does

Drop a URL in (via the web app or the browser extension) and Nucleus:

1. Detects the platform (Instagram, YouTube, X, or generic web).
2. Pulls the caption / title and a preview image — Apify for Instagram, Open Graph
   tags for everything else.
3. Caches Instagram thumbnails locally, since their CDN URLs expire.
4. Asks an LLM which of your existing spaces the item belongs in. If nothing fits
   confidently, the item is parked as **pending** for you to file manually — or, with
   `auto_mode` on, a new space is created for it automatically.

Everything runs on localhost. There's no login, no multi-user support, and no cloud
sync — it's built for one person's bookmarks.

## Stack

| Layer     | Tech |
|-----------|------|
| Frontend  | React 19, Vite 8, TypeScript, react-router-dom, TanStack Query |
| Backend   | Node.js, Hono, TypeScript (ESM) |
| Database  | SQLite (`better-sqlite3`) |
| LLM       | OpenAI SDK against an OpenAI-compatible endpoint (Azure OpenAI) |
| Scraping  | Apify (Instagram), Open Graph fetch (generic web) |
| Extension | Chrome MV3 — one-click "Save to Nucleus" |
| Proxy     | Caddy (optional, local reverse proxy for `nucleus.local`) |

## Project layout

```
backend/      Hono API + SQLite. Entry point: src/index.ts
  src/
    db/         schema.sql (source of truth) + migrate.ts
    core/       save pipeline steps (fetch, classify, cache, split)
    routes/     save, spaces, items, settings, skills
    lib/        shared error handling
  media/        cached preview images, served at /media/*  (gitignored)

web/          React SPA
  src/
    features/   home, spaces, spaceDetail, pending, skills, items
    layout/     app shell, sidebar
    lib/api.ts  fetch wrapper

extension/    Chrome MV3 extension — see extension/README.md

scripts/      Dev-launch scripts: start-dev.bat/.ps1, stop-dev.bat (Windows);
              start-dev.sh, stop-dev.sh (Mac/Linux)
assets/       Source logo/branding assets
Caddyfile     Optional local reverse proxy config
spec.md       Full as-built technical spec
```

## Prerequisites

- Node.js 18+ and npm
- A SQLite-capable environment (bundled via `better-sqlite3`, no separate install
  needed — but it's a native module, so it compiles for your platform on
  `npm install`. That needs standard C++ build tools present: Xcode Command Line
  Tools on macOS (`xcode-select --install`), `build-essential` on Linux
  (Debian/Ubuntu: `sudo apt install build-essential python3`), or the Visual Studio
  Build Tools on Windows (usually already present if you have Node installed via
  nvm-windows/installer).
- An Azure OpenAI (or other OpenAI-compatible) deployment
- An [Apify](https://apify.com) account and API token, for Instagram scraping
- (Optional) [Caddy](https://caddyserver.com/docs/install), only if you want the
  `nucleus.local` local-domain proxy — see
  [Optional: local domains via Caddy](#optional-local-domains-via-caddy)

## Setup

Install dependencies for both workspaces from the repo root:

```
npm install
```

### Backend

Copy `backend/.env.example` to `backend/.env` and fill in:

```
API_KEY=...                          # LLM endpoint key
MODEL=gpt-5-chat                     # deployment name, not a model family name
API_URL=https://your-resource.openai.azure.com/openai/v1
APIFY_API_TOKEN=apify_api_...

DATABASE_URL=./nucleus.db            # optional, this is the default
PORT=3000                            # optional, this is the default
CORS_ORIGIN=http://localhost:5173    # optional, this is the default
```

The backend **exits at boot** if `API_KEY`, `MODEL`, `API_URL`, or `APIFY_API_TOKEN` is
missing — there's no degraded mode.

### Web

Copy `web/.env.example` to `web/.env`:

```
VITE_API_BASE_URL=http://localhost:3000
```

## Running it

The app itself (Node backend + Vite frontend) is fully cross-platform. The only
platform-specific piece is the optional Caddy proxy step, so the root `dev` command
comes in two flavors:

| Platform    | Command |
|-------------|---------|
| Windows     | `npm run dev` |
| Mac / Linux | `npm run dev:unix` |

Both run backend, web, and the Caddy proxy together via `concurrently`. The only
difference is how each resolves the `caddy` binary — Windows uses a hardcoded WinGet
install path, Mac/Linux expects `caddy` to already be on `PATH` (see
[Optional: local domains via Caddy](#optional-local-domains-via-caddy) for install
instructions).

Stop everything on the ports Nucleus uses (works the same on every platform, via the
`kill-port` package):

```
npm run stop
```

**Individually**, if you only need one side — identical on every platform:

```
cd backend && npm run dev     # tsx watch, :3000
cd web && npm run dev         # vite, :5173
```

**Shortcut scripts** (`scripts/`), for launching everything in the background without
keeping a terminal window open — logs go to `dev.log` / `dev-error.log` at the repo root:

- **Windows**: `scripts\start-dev.bat` (or `start-dev.ps1` directly). Close the console
  window freely, the servers keep running. `scripts\stop-dev.bat` shuts them down.
- **Mac / Linux**: `./scripts/start-dev.sh`. Close the terminal freely, the servers keep
  running. `./scripts/stop-dev.sh` shuts them down. Both call `npm run dev:unix` /
  `npm run stop` under the hood — same commands as above, just detached and logged. If
  you haven't already, make them executable once: `chmod +x scripts/*.sh`.

### Optional: local domains via Caddy

The root `Caddyfile` proxies `http://nucleus.local` → the web app and
`http://api.nucleus.local` → the backend, so you can browse to a real hostname instead
of `localhost:5173`. It's already wired into `npm run dev` / `npm run dev:unix`.

To use it:

1. Install Caddy and make sure it's on your `PATH`:
   - **Windows**: `winget install CaddyServer.Caddy` (the root `dev` script points at
     the WinGet install location directly, so no extra `PATH` setup needed)
   - **macOS**: `brew install caddy`
   - **Linux**: see the [official install instructions](https://caddyserver.com/docs/install)
     for your distro's package manager, or download a static binary and put it on `PATH`
2. Point the local hostnames at `127.0.0.1` in your hosts file (`/etc/hosts` on
   Mac/Linux, `C:\Windows\System32\drivers\etc\hosts` on Windows — editing it requires
   admin/root):

```
127.0.0.1  nucleus.local
127.0.0.1  api.nucleus.local
```

This step is optional — `localhost:5173` works fine without it. If you skip it, Caddy
will just fail to bind and you can ignore that log line, or drop the `,proxy` command
from the `dev`/`dev:unix` script if it bothers you.

### Browser extension

See [`extension/README.md`](extension/README.md) for loading the "Save to Nucleus"
Chrome extension, which pushes the active tab's URL straight to the backend.

## Notes

- `backend/src/db/schema.sql` is the source of truth for the database; `migrate.ts`
  applies it idempotently on every boot.
- Save-pipeline failures (a dead Apify call, a bad fetch, an LLM error) are non-fatal —
  the item still saves, just with whatever fields it managed to collect.
- No test framework is configured. Web linting: `cd web && npm run lint` (oxlint).

For the full technical spec — database schema, API routes, and every implementation
detail — see [`spec.md`](spec.md).
