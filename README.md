<p align="center">
  <img src="assets/nucleus-logo.png" alt="Nucleus" width="96" />
</p>

<h1 align="center">Nucleus</h1>

<p align="center">
  Save a link, get it auto-sorted. A personal, single-user tool for capturing URLs
  (Instagram, YouTube, X, or any web page) and letting an LLM file them into your own
  content spaces, sub-spaces, and folders. No manual tagging required.
</p>

---

## What it does

Drop a URL in (via the web app or the browser extension) and Nucleus:

1. Normalizes and detects the platform (Instagram, YouTube, X, or generic web).
2. Pulls the caption/title and a preview image: Apify for Instagram, Open Graph
   tags for everything else. If a site blocks scraping and no caption comes back,
   the URL's own hostname and path words are used as a fallback signal.
3. Caches Instagram thumbnails locally, since their CDN URLs expire.
4. Parks the item as **pending**. There is no inline LLM call any more
   (`classifySpace` is a no-op); you sort pending items yourself in the app, or an
   external Claude Code subagent resolves them through the API (see `CLAUDE.md`).

Everything runs on localhost. There's no login, no multi-user support, and no cloud
sync. It's built for one person's bookmarks.

## Current state: `personal-only` branch

This README describes the **`personal-only`** branch, the personal build that runs on
localhost. It differs from `main`:

- **Auto mode removed.** No automatic sorting on save.
- **Graph view hidden.** Unlinked from the sidebar and routes (the code still lives on `main`).
- **Note editor.** Opening an item shows the preview on the left (playable YouTube and
  Instagram, rename the title any time) and an Obsidian-dark TipTap note card on the
  right (bullets, checklists, tables, markdown in and out).
- **Batch link sorting.** Paste several links (e.g. WhatsApp text) in the search bar and
  they all queue in **Pending**. Each opens as wheel, then card (player and note), then
  confirm. A **Sort all** button runs the whole queue; there is a discard (bin) per item,
  and the outer page doesn't scroll while the wheel is open.
- **Hierarchical "Move to space".** Opens inside the item's current space (with its
  sub-spaces and "Lounge"), has a back button, and search reaches every space.
- **Settings.** The About tab was replaced by a **Shortcuts** tab.
- **Skills page** (details below).

### Skills page

Maps the real Claude Code skills on the machine running the backend (so it is
local-only; it can't be deployed to the cloud):

- **Skills:** `~/.claude/skills/<name>/SKILL.md`. Rendered read-only in the rich editor;
  **Edit** opens the whole `SKILL.md` as plain text and saves it verbatim (a
  `SKILL.md.bak` is written first, and a save is refused if the file changed on disk).
  Changing `name:` in the frontmatter renames the folder and everything on the page.
- **Plugins:** installed Claude Code plugins and their skills, read-only.
- **Archived:** archiving moves the folder to `~/.claude/skills-archive/`, which hides it
  from Claude Code; unarchive moves it back.
- **Tags:** add tags to a skill and filter the list by tag. Stored in
  `~/.claude/nucleus-skill-tags.json`, never inside `SKILL.md`.
- New skills Claude creates appear on their own (refetch every 15s and on focus).
- The page fits the screen: the list and the open skill scroll independently.

## Architecture

```mermaid
flowchart LR
    ext["Chrome extension\n(Save to Nucleus)"]
    web["Web app\nReact + Vite, :48213"]
    api["Backend API\nHono + TypeScript, :3000"]
    db[("SQLite\nnucleus.db")]
    media["backend/media/\ncached thumbnails"]
    apify["Apify\n(Instagram scraper)"]
    og["Open Graph fetch\n(generic web pages)"]

    ext -- "POST /api/save" --> api
    web -- "fetch via lib/api.ts" --> api
    api --> db
    api -- "cacheImage()" --> media
    api -- "fetchCaption(): Instagram" --> apify
    api -- "fetchCaption(): other URLs" --> og
    api -- "/media/*" --> web
```

Caddy is an optional local reverse proxy in front of the web app and API (see
[Optional: local domains via Caddy](#optional-local-domains-via-caddy)). It isn't in
the diagram above, since the app works the same without it.

## Save pipeline

> **Stale on this branch:** the classify step below (and the LLM / token-optimization
> sections) describe the old inline LLM call, which is gone. `classifySpace` is a no-op and
> items always land pending. The rest of the pipeline is accurate.

Everything below happens inside a single `POST /api/save` call
(`backend/src/routes/save.ts`, orchestrating `backend/src/core/`):

```mermaid
flowchart TD
    A["POST /api/save { url, space_id? }"] --> B["normalizeUrl()\nlowercase host, strip utm/fbclid/etc,\nreel → reels"]
    B --> C{"URL already saved?"}
    C -- yes --> C1["Return existing item\n{ duplicate: true }"]
    C -- no --> D["detectPlatform()\nregex, no network"]
    D --> E["fetchCaption()\nApify (Instagram) or Open Graph (web)"]
    E --> F{"platform == Instagram?"}
    F -- yes --> G["cacheImage()\ndownload thumbnail to backend/media/"]
    F -- no --> H
    G --> H{"space_id given directly?"}
    H -- yes --> H1["Assign to that space\nstatus = saved, skip classification"]
    H -- no --> I{"caption or URL fallback text?"}
    I -- no --> I1["status = pending_space"]
    I -- yes --> J["classifySpace()\nbuildClassifierInput() compacts the caption,\nLLM picks space / sub-space / folder"]
    J --> K{"matched?"}
    K -- yes --> K1["Assign space (+ folder if any)\nstatus = saved"]
    K -- "no" --> K3["Store suggested_space\nstatus = pending_space"]
    H1 --> L["splitCaption()\nfirst sentence → caption,\nrest → description"]
    K1 --> L
    K2 --> L
    K3 --> L
    I1 --> L
    L --> M["INSERT INTO items\n201 response"]
```

A couple of details that aren't obvious from the diagram:

- **Compaction is LLM-input-only.** The caption sent to the model is shortened
  (hashtags pulled into a `Tags:` line, only the opening hook kept), but the full
  caption is still stored; the split into `caption`/`description` happens *after*
  classification, from the untouched original.
- **Failures are non-fatal.** A dead Apify call, a bad fetch, or an LLM error is
  caught and logged; the item still saves with whatever fields it managed to
  collect.

## Data model

Three levels of organization, all optional beyond the first:

```mermaid
erDiagram
    SPACES ||--o{ SPACES : "sub-space of"
    SPACES ||--o{ FOLDERS : has
    SPACES ||--o{ ITEMS : contains
    FOLDERS ||--o{ ITEMS : contains
    ITEMS ||--o{ ITEM_IMAGES : has
```

- **Spaces** can nest one level deep (`parent_space_id`). A space and its
  sub-spaces are how the LLM's `matched_space_name` / `matched_parent_name` pair
  disambiguates same-named sub-spaces under different parents.
- **Folders** live inside a space or sub-space, name only, no further nesting.
  They're cheaper than a sub-space when you just want a filter, not a new topic.
- **Items** are the saved URLs; `status` is `saved`, `pending_space`, or `archived`.

See [`spec.md`](spec.md) for the full column-by-column schema.

## Token optimization

The classifier (`backend/src/core/classifySpace.ts`) sends the current caption plus
every existing space/sub-space/folder to the LLM on **every save**, and that list is
never cached or summarized, so its size is a permanent per-call tax. A 2026-07-16
session measured and cut this:

- Worst case (a long, hashtag-heavy Instagram caption) cost ~550 tokens/save before
  the change.
- Fix: a new `buildClassifierInput()` helper extracts and dedupes hashtags into a
  `Tags:` line, strips them from the body, and keeps only the opening ~1-2 sentences
  (or ~300 chars), for the LLM input only; the stored `caption`/`description` are untouched.
  The system prompt was also compressed (~185 → ~75 tokens) and the space list
  tightened.
- Result: **43.6% average token reduction**, up to **62% on the worst case**, with
  **zero routing accuracy regression** (5/5 = 5/5 across real and synthetic test
  cases, verified by a second model).

Re-run the comparison yourself with `backend/scripts/eval-classify.ts` and
`backend/scripts/show-compact.ts`.

## Stack

| Layer     | Tech |
|-----------|------|
| Frontend  | React 19, Vite 8, TypeScript, react-router-dom, TanStack Query |
| Backend   | Node.js, Hono, TypeScript (ESM) |
| Database  | SQLite (`better-sqlite3`) |
| Editor    | TipTap v3 (notes and skill viewing), markdown in and out |
| Scraping  | Apify (Instagram), Open Graph fetch (generic web) |
| Extension | Chrome MV3, one-click "Save to Nucleus" |
| Proxy     | Caddy (optional, local reverse proxy for `nucleus.local`) |

## Project layout

```
backend/      Hono API + SQLite. Entry point: src/index.ts
  src/
    db/         schema.sql (source of truth) + migrate.ts (also backs up nucleus.db on boot)
    core/       save pipeline steps: detectPlatform, fetchCaption, cacheImage,
                classifySpace, buildClassifierInput, splitCaption, urlUtils
    routes/     save, spaces, folders, items, settings, skills (+ plugins)
    lib/        shared error handling
  scripts/      eval + audit scripts (eval-classify, show-compact, audit-persistence, ...)
  media/        cached preview images, served at /media/*  (gitignored)

web/          React SPA
  src/
    features/   home, spaces, spaceDetail, pending, skills, items
    layout/     app shell, sidebar
    lib/api.ts  fetch wrapper

extension/    Chrome MV3 extension, see extension/README.md

scripts/      Dev-launch scripts: start-dev.bat/.ps1, stop-dev.bat (Windows);
              start-dev.sh, stop-dev.sh (Mac/Linux)
assets/       Source logo/branding assets
Caddyfile     Optional local reverse proxy config
spec.md       Full as-built technical spec (database schema, API routes)
```

## Prerequisites

- Node.js 18+ and npm
- A SQLite-capable environment (bundled via `better-sqlite3`, no separate install
  needed, but it's a native module, so it compiles for your platform on
  `npm install`. That needs standard C++ build tools present: Xcode Command Line
  Tools on macOS (`xcode-select --install`), `build-essential` on Linux
  (Debian/Ubuntu: `sudo apt install build-essential python3`), or the Visual Studio
  Build Tools on Windows (usually already present if you have Node installed via
  nvm-windows/installer).
- An Azure OpenAI (or other OpenAI-compatible) deployment
- An [Apify](https://apify.com) account and API token, for Instagram scraping
- (Optional) [Caddy](https://caddyserver.com/docs/install), only if you want the
  `nucleus.local` local-domain proxy, see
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
CORS_ORIGIN=http://localhost:48213    # optional, this is the default
```

The backend **exits at boot** if `API_KEY`, `MODEL`, `API_URL`, or `APIFY_API_TOKEN` is
missing; there's no degraded mode.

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
difference is how each resolves the `caddy` binary: Windows uses a hardcoded WinGet
install path, Mac/Linux expects `caddy` to already be on `PATH` (see
[Optional: local domains via Caddy](#optional-local-domains-via-caddy) for install
instructions).

Stop everything on the ports Nucleus uses (works the same on every platform, via the
`kill-port` package):

```
npm run stop
```

**Individually**, if you only need one side (identical on every platform):

```
cd backend && npm run dev     # tsx watch, :3000
cd web && npm run dev         # vite, :48213
```

**Shortcut scripts** (`scripts/`), for launching everything in the background without
keeping a terminal window open. Logs go to `dev.log` / `dev-error.log` at the repo root:

- **Windows**: `scripts\start-dev.bat` (or `start-dev.ps1` directly). Close the console
  window freely, the servers keep running. `scripts\stop-dev.bat` shuts them down.
- **Mac / Linux**: `./scripts/start-dev.sh`. Close the terminal freely, the servers keep
  running. `./scripts/stop-dev.sh` shuts them down. Both call `npm run dev:unix` /
  `npm run stop` under the hood, same commands as above, just detached and logged. If
  you haven't already, make them executable once: `chmod +x scripts/*.sh`.

### Optional: local domains via Caddy

The root `Caddyfile` proxies `http://nucleus.local` → the web app and
`http://api.nucleus.local` → the backend, so you can browse to a real hostname instead
of `localhost:48213`. It's already wired into `npm run dev` / `npm run dev:unix`.

To use it:

1. Install Caddy and make sure it's on your `PATH`:
   - **Windows**: `winget install CaddyServer.Caddy` (the root `dev` script points at
     the WinGet install location directly, so no extra `PATH` setup needed)
   - **macOS**: `brew install caddy`
   - **Linux**: see the [official install instructions](https://caddyserver.com/docs/install)
     for your distro's package manager, or download a static binary and put it on `PATH`
2. Point the local hostnames at `127.0.0.1` in your hosts file (`/etc/hosts` on
   Mac/Linux, `C:\Windows\System32\drivers\etc\hosts` on Windows; editing it requires
   admin/root):

```
127.0.0.1  nucleus.local
127.0.0.1  api.nucleus.local
```

This step is optional; `localhost:48213` works fine without it. If you skip it, Caddy
will just fail to bind and you can ignore that log line, or drop the `,proxy` command
from the `dev`/`dev:unix` script if it bothers you.

### Browser extension

See [`extension/README.md`](extension/README.md) for loading the "Save to Nucleus"
Chrome extension, which pushes the active tab's URL straight to the backend at
`localhost:3000` (deliberately not the Caddy hostname, since the extension needs to
work whether or not the proxy is running).

## Notes

- `backend/src/db/schema.sql` is the source of truth for the database; `migrate.ts`
  applies it idempotently on every boot, and writes a `nucleus.db.bak` snapshot first.
- Save-pipeline failures (a dead Apify call, a bad fetch) are non-fatal.
  The item still saves, just with whatever fields it managed to collect.
- No test framework is configured. Web linting: `cd web && npm run lint` (oxlint).
  Several `backend/scripts/*.ts` files double as manual verification/audit tools.

For the full technical spec (database schema, API routes, and every implementation
detail) see [`spec.md`](spec.md).
