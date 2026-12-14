# Trikot-Bee

Full-Stack-Web-App für photorealistische **3D-Trikotkonfiguration** mit minimalistischer Studio-UI und integrierter **Wettbewerbs- & Voting-Engine**, optimiert für **Cloudflare Workers + Static Assets**, **D1** und **R2**.

## Architektur & Stack

- **Runtime & Hosting**: **Cloudflare Workers + Static Assets** (`wrangler.toml`) — API (`/api/*`) und gebaute SPA (`apps/web/dist`) laufen auf derselben Domain (kein CORS-Overhead).
- **Frontend & 3D-Designer (`apps/web`)**: React 19, TypeScript, Vite, Tailwind CSS, Zustand (Undo/Redo-History), TanStack Query, Three.js (`@react-three/fiber`) + Fabric.js Offscreen-UV-Canvas (`THREE.CanvasTexture`, PBR-Maps, `.glb/.gltf`-Support, WebP-Front/Back-Snapshot-Export).
  - **Enhanced 3D Designer**: Drag & Drop direkt auf das 3D-Trikot oder in die Sidebar, `Ctrl+V` Clipboard-Paste, automatische clientseitige Hintergrundentfernung (`backgroundRemoval.ts`) mit Schachbrett-Vorher/Nachher-Vorschau, Toleranz-Slider (`5–90`), Innenflächen-Entfernung, Auto-Zuschnitt und **7 UV-Zonen** (`chest_left`, `chest_center`, `chest_right`, `sleeve_left`, `sleeve_right`, `neck_back`, `back_lower`).
- **Backend API (`apps/api`)**: Hono auf Cloudflare Workers, TypeScript, Zod, Drizzle ORM (`drizzle-orm/d1`), WebCrypto (`PBKDF2-SHA256`, `HS256` via `jose`), HttpOnly Cookies, Magic-Byte-/Pixel-Bomb-Image-Validator (`25_000_000` Pixel, max. 2 MB Logo / 3 MB Preview).
- **Datenbank (`D1`) & Object Storage (`R2`)**:
  - **Cloudflare D1** (SQLite + Drizzle ORM + SQL-Migrationen in `apps/api/migrations/`).
  - **Cloudflare R2** (`MEDIA_BUCKET`) für `.glb`-Templates, hochgeladene Logos und WebP-Vorschaubilder.
- **Shared Package (`packages/shared`)**: Geteilte Zod-Schemas, `DesignConfig`-Typen (`7` UV-Zonen) und deterministische Contest-Phasen-/Leaderboard-Logik (`getContestPhase()`, `compareLeaderboardEntries()`).
- **Developer Tooling**: **CodeGraph** (`pnpm codegraph:init`) zur Code-Indexierung sowie **Ponytail**-Regeln & -Skills ([`AGENTS.md`](./AGENTS.md), [`.agents/rules/ponytail.md`](./.agents/rules/ponytail.md), `.agents/skills/`).

## Projektstruktur

```text
trikot-bee/
├── packages/
│   └── shared/              # Zod-Schemas, DesignConfig (7 UV-Zonen), Contest-Logik
├── apps/
│   ├── web/                 # React + Three.js + Fabric.js 3D Studio
│   │   └── src/
│   │       ├── engine/      # ThreeJerseyViewport, UvCanvasManager, backgroundRemoval, PBR/Mesh
│   │       ├── features/    # editor (EditorPage, AssetDropPanel), gallery, contests, auth, layout
│   │       ├── api/         # Typisierter Fetch-Client & TanStack Query Hooks
│   │       └── stores/      # Zustand (Undo/Redo-History & Auth-State)
│   └── api/                 # Hono Cloudflare Worker + D1 + R2
│       ├── migrations/      # 0001_initial.sql (Schema), 0002_seed.sql (Templates, Admin, Contests)
│       └── src/
│           ├── worker.ts    # Hono Entrypoint + Static Assets Fallback
│           ├── domain/      # ContestRules, DomainError
│           ├── application/ # Auth, Templates, Assets, Designs, Contests Services
│           ├── infrastructure/ # D1 Drizzle Schema, R2 Storage, WebCrypto, ImageValidator
│           └── presentation/# Hono Routes, Auth/RBAC Middleware, Error-Handler
├── wrangler.toml            # Cloudflare Workers, Static Assets, D1 & R2 Bindings
├── .dev.vars.example        # Lokale Wrangler Secrets Vorlage
└── CLOUDFLARE_SETUP.md      # 5-Schritte-Cloudflare-Setup-Anleitung
```

## Setup & Deployment (Cloudflare)

Die vollständige Einrichtung (D1-Datenbank, R2-Bucket, Secrets, Migrationen und Deployment) steht in [`CLOUDFLARE_SETUP.md`](./CLOUDFLARE_SETUP.md).

Kurzfassung für lokale Entwicklung mit Wrangler (Admin-Zugang nach dem Seeden über einen neu registrierten User + `role = 'ADMIN'` in D1 oder per Passwort-Hash-Update aktivieren):

```bash
pnpm install
cp .dev.vars.example .dev.vars
pnpm db:migrate:local
pnpm dev:cf
```

## Wichtige Befehle

| Befehl | Beschreibung |
| --- | --- |
| `pnpm test` | Führt alle Unit- und Integrationstests in `shared`, `api` und `web` aus |
| `pnpm typecheck` | TypeScript-Prüfung über alle Workspaces |
| `pnpm build` | Baut `shared`, prüft `api` und erstellt das Vite-Bundle `apps/web/dist` |
| `pnpm dev:cf` | Baut `shared` & `web` und startet den lokalen Cloudflare Worker (`wrangler dev`) |
| `pnpm deploy` | Baut `shared` & `web` und deployt Worker + Static Assets via `wrangler deploy` |
| `pnpm db:migrate:local` | Wendet D1-Migrationen lokal an (`trikot-bee-db --local`) |
| `pnpm db:migrate:remote` | Wendet D1-Migrationen auf Cloudflare an (`trikot-bee-db --remote`) |
| `pnpm codegraph:init` | Initialisiert/aktualisiert den lokalen CodeGraph-Index (`.codegraph/`) |

> **Hinweis für Windows (PowerShell):** Falls die ExecutionPolicy `.ps1`-Shims blockiert, Befehle über `cmd /c pnpm ...` ausführen.

## Sicherheits- & Qualitätsmaßnahmen

- **Upload- & Media-Schutz**: Magic-Byte-Prüfung (PNG, WebP, JPEG; Ablehnung roher SVGs im API-Upload), Pixel-Bomb-Limit (`25_000_000` Pixel), Größenlimits (2 MB Logo, 3 MB Preview) und Auslieferung über `/api/v1/media/*` mit `Content-Security-Policy: default-src 'none'; sandbox` und `X-Content-Type-Options: nosniff`.
- **VRAM-Schutz im 3D-Editor**: Persistente `THREE.CanvasTexture` pro Session (`needsUpdate = true`) + `.dispose()` beim Unmount.
- **Sicheres Voting & Deterministische Phasen**: `allowSelfVote`-Prüfung, `maxVotesPerUser`-Durchsetzung, eindeutige DB-Constraints (`UNIQUE(contest_id, submission_id, voter_id)`) sowie deterministische Berechnung von Contest-Phasen (`UPCOMING`, `SUBMISSION`, `VOTING`, `CLOSED`).
