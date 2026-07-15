# spec.md

## Project: Nucleus ("nucleus")

> Living spec reflecting the **current, as-built** design of the system as of 2026-07-15.
> Sections marked **[PLANNED — NOT BUILT]** describe scope that is designed but has no
> implementation yet (mobile app, Turso sync, auth). Everything else describes code that
> exists and runs today.

---

## Stack (actual)

```
Frontend (web)  : React 19 + Vite 8 + TypeScript
Routing         : react-router-dom v7
State / sync    : TanStack React Query v5 + local component state
UI libs         : lucide-react (icons), react-markdown + remark-gfm (skill content)
Lint            : oxlint
Backend         : Node.js + Hono v4 + TypeScript (ESM)
Server runtime  : @hono/node-server; tsx (dev, watch) / node --env-file (prod)
Database        : SQLite local file (better-sqlite3) — nucleus.db
LLM             : OpenAI SDK against an OpenAI-compatible endpoint (Azure OpenAI),
                  deployment set via MODEL (e.g. gpt-5-chat)
Preview / scrape: Apify (apify~instagram-scraper) for Instagram;
                  Open Graph fetch for generic web links; per-platform fetchers
Browser ext     : Chrome MV3 extension "Save to Nucleus" (extension/)
Auth            : None — personal use, single user, no auth layer
Deployment      : Localhost only (deployment target TBD)
```

> No Dockerfile, CI config, or deployment pipeline exists or is planned at this stage.

> **Note on the LLM provider:** the original pre-build spec targeted the Anthropic API
> (`claude-sonnet-4-6`). The implementation instead uses the OpenAI SDK pointed at an
> Azure OpenAI (OpenAI-compatible) endpoint, configured with `API_KEY`, `API_URL`, and
> `MODEL`. See `backend/src/core/classifySpace.ts`.

---

## Database Schema (as implemented)

> Source of truth: `backend/src/db/schema.sql`. Applied on boot by `db/migrate.ts`.

### Table: `spaces`

User-defined content folder (e.g. "Speak", "Learn", "Startup").

```sql
CREATE TABLE spaces (
  id          TEXT PRIMARY KEY,          -- UUID v4
  name        TEXT NOT NULL UNIQUE,      -- e.g. "Speak", "Learn"
  emoji       TEXT,                      -- optional icon
  description TEXT,                      -- optional; also fed to the classifier prompt
  created_at  TEXT NOT NULL,             -- ISO 8601
  updated_at  TEXT NOT NULL              -- ISO 8601
);
CREATE UNIQUE INDEX idx_spaces_name ON spaces(name);
```

- `description`, when present, is injected into the LLM classification prompt to improve matching.
- Deleting a space is destructive; affected items are reset (see DELETE `/api/spaces/:id`).

### Table: `items`

A single saved URL with enriched metadata and assigned space.

```sql
CREATE TABLE items (
  id              TEXT PRIMARY KEY,       -- UUID v4
  url             TEXT NOT NULL UNIQUE,   -- original URL
  platform        TEXT NOT NULL,          -- "Instagram" | "YouTube" | "X" | "Web" | site name | "Unknown"
  media_type      TEXT NOT NULL,          -- "Short-form video" | "Post" | "Video" | "Story" | "Link" | ...
  caption         TEXT,                   -- first sentence of caption (see split logic)
  author          TEXT,                   -- author/handle when available
  description     TEXT,                   -- longer body; remainder of a long caption lands here
  notes           TEXT,                   -- user-authored notes
  space_id        TEXT REFERENCES spaces(id) ON DELETE SET NULL,
  thumbnail       TEXT,                   -- CDN URL, or a local /media/<id>.<ext> path (Instagram)
  suggested_space TEXT,                   -- LLM-suggested new space name (pending case)
  status          TEXT NOT NULL DEFAULT 'saved',  -- "saved" | "pending_space" | "archived"
  saved_at        TEXT NOT NULL           -- ISO 8601
);
CREATE UNIQUE INDEX idx_items_url ON items(url);
CREATE INDEX idx_items_space_id ON items(space_id);
CREATE INDEX idx_items_status ON items(status);
```

- `status` values: `saved`, `pending_space` (awaiting user space assignment), `archived`.
- `url` unique — re-saving returns the existing item with `{ duplicate: true }`.
- Long captions are split: first sentence stays in `caption`, remainder moves to `description`
  (`core/splitCaption.ts`), done *after* classification so the model sees the full caption.

### Table: `settings`

Key/value store; values are JSON-encoded.

```sql
CREATE TABLE settings ( key TEXT PRIMARY KEY, value TEXT NOT NULL );
```

- Known key: `auto_mode` (boolean). When true, a confidently-*suggested* new space is
  auto-created and assigned instead of parking the item as pending.

### Table: `skills`

User-authored markdown "skills" (reusable notes/prompts), unrelated to items.

```sql
CREATE TABLE skills (
  id          TEXT PRIMARY KEY,           -- UUID v4
  name        TEXT NOT NULL,
  description TEXT,
  content     TEXT NOT NULL,              -- markdown
  tags        TEXT NOT NULL DEFAULT '[]', -- JSON array of strings
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_skills_created_at ON skills(created_at);
```

---

## RBAC Model (as implemented)

> Not applicable — single-user personal tool, no authentication, no roles.
> All operations are implicitly permitted. CORS restricts the browser origin only.

---

## API Endpoints (as implemented)

All routes are mounted in `backend/src/index.ts`. Errors use a structured
`{ error: { code, message } }` shape via `lib/errors.ts` (`ApiError`).

Infrastructure:
```
GET   /health            → { ok: true }
GET   /media/*           → static files (locally cached preview images)
```

### `/api/save` — Save pipeline · `routes/save.ts`

```
POST /api/save
  Body: { url: string, space_id?: string }
```
Pipeline:
1. `detectPlatform(url)` — regex → `{ platform, mediaType }`, zero network.
2. Duplicate check on `url` → returns existing item + `{ duplicate: true }`.
3. `fetchCaption(url, platform)` — Apify for Instagram; Open Graph for generic web;
   returns `{ caption, thumbnail, author, description, siteName? }`. Failures are swallowed
   (item still saved). A generic `"Web"` platform is refined to `siteName` when available.
4. Instagram thumbnails are cached locally via `cacheImage(id, url)` → `/media/<id>.<ext>`
   (their signed CDN URLs expire). Other platforms keep their stable CDN URL.
5. Assignment:
   - If `space_id` was provided (saved from inside a space) → assign, `status = "saved"`,
     classification skipped.
   - Else if a caption exists → `classifySpace(...)`:
     - `matched` → assign, `status = "saved"`.
     - else if `auto_mode` on and a `suggested` name → `findOrCreateSpaceByName`, assign, `saved`.
     - else → store `suggested_space`, leave `status = "pending_space"`.
   - Else (no caption) → `status = "pending_space"`.
6. Long-caption split applied last (see schema notes). Returns the item `201`.

### `/api/spaces` — Space management · `routes/spaces.ts`

```
GET    /api/spaces               → all spaces, created_at ASC
POST   /api/spaces               Body: { id?, name, emoji?, description? } → 201 (409 on dup name)
PATCH  /api/spaces/:id           Body: { name?, emoji?, description? }     → updated (409 on dup name)
DELETE /api/spaces/:id           → 204; items in it become space_id=NULL, status="pending_space"
```
Exports `findOrCreateSpaceByName(name)` used by the save/resolve flows.

### `/api/items` — Item retrieval & mutation · `routes/items.ts`

```
GET    /api/items?space_id=&status=   → items filtered by space and/or status, saved_at DESC
PATCH  /api/items/:id                 Body: { caption?, notes?, space_id?, status? }
                                        status ∈ { "saved", "archived" }
POST   /api/items/:id/resolve         Body: { action, spaceName?, spaceId? }
                                        action ∈ { accept, custom, existing, decline }
                                        (only valid while status == "pending_space")
DELETE /api/items/:id                 → 204 (hard delete)
```
Resolve semantics: `accept` uses the stored `suggested_space`; `custom` uses `spaceName`
(both find-or-create); `existing` assigns `spaceId`; `decline` clears the suggestion and
leaves the item pending.

### `/api/settings` — Key/value settings · `routes/settings.ts`

```
GET   /api/settings/:key   → { value }   (auto_mode defaults to false)
PATCH /api/settings/:key   Body: { value } → { value }   (JSON-encoded)
```

### `/api/skills` — Skills · `routes/skills.ts`

```
GET    /api/skills           → all skills, created_at DESC (tags parsed to string[])
POST   /api/skills           Body: { name, content, description?, tags? } → 201
DELETE /api/skills/:id       → 204
```

---

## Frontend Pages & Routes (as implemented)

Source: `web/src/App.tsx`. All routes render inside `layout/AppLayout`.

```
/              → HomePage          (features/home)      — save bar + overview
/spaces        → SpacesPage        (features/spaces)    — grid of spaces
/spaces/new    → NewSpace          (pages/NewSpace)     — create space form
/spaces/:id    → SpaceDetailPage   (features/spaceDetail)— items in a space
/skills        → SkillsPage        (features/skills)    — markdown skills CRUD
/pending       → PendingPage       (features/pending)   — resolve pending_space items
```
Additional feature module `features/items` holds shared item card/detail UI.
API base URL: `import.meta.env.VITE_API_BASE_URL` (default `http://localhost:3000`),
see `web/src/lib/api.ts`.

### Browser extension (`extension/`)

Chrome MV3 extension "Save to Nucleus" (`manifest.json`, `background.js`). Clicking the
toolbar action POSTs the active tab's URL to `http://localhost:3000/api/save`.

### Mobile (React Native + Expo) **[PLANNED — NOT BUILT]**

```
HomeScreen     → equivalent of /
SpaceScreen    → equivalent of /spaces/:id
PendingScreen  → equivalent of /pending
```
> Shared `core/` logic (regex detection, fetch, LLM classification) is written once in
> TypeScript and can be imported by a future mobile client.

---

## Auth & Onboarding Flow (as implemented)

> No auth, no login. First run: user lands on `/`, creates spaces, starts saving URLs.
>
> **[PLANNED — NOT BUILT]** — if multi-user is ever added, a `users` table plus JWT or
> magic-link auth would be introduced. Not in scope.

---

## Non-Functional Notes (actual)

| Area | Current state |
|---|---|
| Rate limiting | None — single user |
| CORS | Enabled; origin from `CORS_ORIGIN` (default Vite dev server `:5173`) |
| Security headers / HTTPS | None — localhost only |
| Error handling | `ApiError` + `app.onError` → structured JSON; pipeline steps wrapped in try/catch |
| Apify / fetch failures | Swallowed — item still saved (caption/thumbnail may be null) |
| TLS interception | `NODE_EXTRA_CA_CERTS` supported for local AV/proxy SSL scanning (e.g. Avast) |
| Image durability | Instagram thumbnails cached to `backend/media/` and served from `/media/*` |
| DB perf | SQLite local file — fast at personal scale |
| Testing | No tests, no framework configured |
| Deployment | Localhost only |
| Mobile / Turso sync | **[PLANNED — NOT BUILT]** |

---

## Environment Variables (as required by the code)

### Backend (`backend/.env`) — see `backend/.env.example`

```env
# LLM (OpenAI-compatible, e.g. Azure OpenAI) — all three required; server exits if missing
API_KEY=...
MODEL=gpt-5-chat                 # deployment name, not a model family
API_URL=https://your-resource.openai.azure.com/openai/v1

# Apify — required; server exits if missing
APIFY_API_TOKEN=apify_api_...

# Optional
DATABASE_URL=./nucleus.db        # defaults to ./nucleus.db
PORT=3000                        # defaults to 3000
CORS_ORIGIN=http://localhost:5173
# NODE_EXTRA_CA_CERTS=./avast-root.pem   # only if a local AV/proxy does TLS interception
```
> Required at boot (`index.ts`): `API_KEY`, `MODEL`, `API_URL`, `APIFY_API_TOKEN`.

### Frontend web (`web/.env`) — see `web/.env.example`

```env
VITE_API_BASE_URL=http://localhost:3000
```

### Mobile (`mobile/.env`) **[PLANNED — NOT BUILT]**

```env
EXPO_PUBLIC_API_BASE_URL=http://192.168.x.x:3000
```

---

## Core Pipeline (as implemented) — `backend/src/core/`

```
detectPlatform.ts
  → in: url  → out: { platform, mediaType }
  → regex on domain/path. Handles Instagram (reel/tv/p/stories), YouTube (shorts/watch/youtu.be),
    X/Twitter (status). Any other http(s) URL → { "Web", "Link" }; else { "Unknown", "Unknown" }.

fetchCaption.ts
  → in: { url, platform }  → out: { caption, thumbnail, author, description, siteName? }
  → Instagram uses Apify actor apify~instagram-scraper (run-sync-get-dataset-items).
    Generic web links use Open Graph tags. Failures return nulls, never throw fatally.

cacheImage.ts
  → in: (id, url)  → out: local "/media/<id>.<ext>" path, or the original url on failure
  → downloads to backend/media/ so expiring signed URLs (Instagram) don't rot.

splitCaption.ts
  → splitFirstSentence(text) → { title, rest }; used to shorten long captions.

classifySpace.ts
  → in: { caption, platform, mediaType, spaces }  → out: { matched: Space|null, suggested: string|null }
  → OpenAI SDK chat.completions, response_format json_object, model = env MODEL.
  → Prompt injects the current space list (name + description); biased toward matching an
    existing space; suggested new names are a single capitalized word.
```

---

## Divergence From Original Pre-Build Plan

The original `spec.md` was written before any code existed; this file now reflects the
shipped system. Notable divergences:

- **LLM provider:** Anthropic (`claude-sonnet-4-6`) → OpenAI SDK on Azure OpenAI (`MODEL`).
- **Schema growth:** `spaces` gained `description`/`updated_at`; `items` gained
  `author`/`description`/`notes` and an `archived` status; new `settings` and `skills` tables.
- **New surfaces:** `/api/settings` (auto-mode), `/api/skills`, `POST /items/:id/resolve`,
  `PATCH /items/:id`, `PATCH /spaces/:id`.
- **New core steps:** local image caching (`cacheImage`) + caption splitting (`splitCaption`).
- **Generic web links:** Open Graph previews for non-social URLs (not just Instagram).
- **Browser extension:** Chrome MV3 "Save to Nucleus" (not in the original plan).
- **Platforms live:** Instagram, YouTube, X/Twitter, and generic Web.

### Still not built
- React Native + Expo mobile app
- Turso migration for mobile DB sync
- Any auth / multi-user support
