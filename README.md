# Trikot-Bee

Selbst gehostete, mandantenfähige Full-Stack-Web-App für photorealistische **3D-Trikotkonfiguration** mit minimalistischer Studio-UI und integrierter **Wettbewerbs- & Voting-Engine**.

## Architektur & Stack

- **Frontend (`apps/web`)**: React 19, TypeScript, Vite, Tailwind CSS, Zustand (Undo/Redo-History), TanStack Query
- **3D/2D Rendering-Pipeline (`apps/web/src/engine`)**: Three.js (React Three Fiber) + Fabric.js Offscreen-UV-Canvas → persistente `THREE.CanvasTexture` mit `requestAnimationFrame`-Throttling, prozeduralen PBR-Maps (Normal, Roughness, AO) sowie `.glb/.gltf`-Support und standardisiertem Front/Back-WebP-Snapshot-Export
- **Backend API (`apps/api`)**: Node.js 22, Fastify 5, TypeScript, Zod, Drizzle ORM, Argon2id, HttpOnly JWT Access- & rotierende Refresh-Cookies, `sharp` Logo-Sanitisierung
- **Datenbank & Storage**: PostgreSQL 16 (ACID-Transaktionen mit `pg_advisory_xact_lock` gegen Voting-Race-Conditions) + MinIO (S3-kompatibler Object Storage)
- **Shared Package (`packages/shared`)**: Geteilte Zod-Schemas, `DesignConfig`-Typen und deterministische `getContestPhase()`-Logik
- **Reverse Proxy**: Caddy 2 (Auto-HTTPS, HTTP/3, SPA-Auslieferung, Security-Header)

## Projektstruktur

```text
trikot-bee/
├── packages/
│   └── shared/              # Zod-Schemas, DesignConfig-Typen, Contest-Phase-Logik
├── apps/
│   ├── web/                 # Minimalistisches React + Three.js + Fabric.js Studio
│   │   └── src/
│   │       ├── engine/      # ThreeJerseyViewport, UvCanvasManager, PBR & Procedural Mesh
│   │       ├── features/    # editor, gallery, contests, auth, layout
│   │       ├── api/         # Typisierter Fetch-Client & TanStack Query Hooks
│   │       └── stores/      # Zustand (Undo/Redo-History & Auth-State)
│   └── api/                 # Fastify Clean-Architecture Backend
│       └── src/
│           ├── domain/      # ContestRules, DomainError
│           ├── application/ # Auth, Templates, Assets, Designs, Contests Use Cases
│           ├── infrastructure/ # Drizzle DB, SQL-Migrationen, MinIO S3, Sharp, JWT/Argon2id
│           └── presentation/# Fastify Routes, Auth/RBAC Middleware, Error-Handler
└── docker/
    ├── Caddyfile
    ├── Dockerfile.api
    ├── Dockerfile.web
    └── docker-compose.yml
```

## Schnellstart (Docker Compose)

1. Umgebungsvariablen anlegen:
   ```bash
   cp .env.example .env
   ```
   *(Passwörter und `JWT_SECRET` in `.env` anpassen.)*

2. Stack starten:
   ```bash
   docker compose --env-file .env -f docker/docker-compose.yml up -d --build
   ```

3. Anwendung öffnen unter `http://localhost` (oder der in `SITE_ADDRESS` konfigurierten Domain).

> Beim ersten Start werden automatisch die PostgreSQL-Migrationen ausgeführt, 5 Standard-Trikot-Templates angelegt und ein Demo-Admin (`admin@trikot-bee.local` / `Admin1234!`) sowie zwei Beispiel-Wettbewerbe geseedet.

## Lokale Entwicklung

Voraussetzungen: Node.js ≥ 22, pnpm ≥ 9, PostgreSQL 16 und MinIO (z. B. über `docker compose up postgres minio`).

```bash
pnpm install
pnpm dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:3000`

## Sicherheits- & Produktions-Maßnahmen

- **Logo-Upload-Schutz**: Magic-Byte-Prüfung, Pixel-Bomb-Limit (`25_000_000` Pixel), Verbot von SVG-Skripten, serverseitige Neukodierung als WebP (max. `1024×1024`, max. 2 MB) und Auslieferung mit `Content-Security-Policy: default-src 'none'; sandbox`.
- **VRAM-Schutz im 3D-Editor**: Exakt eine persistente `THREE.CanvasTexture` pro Session (`needsUpdate = true` statt Neuallokation) + verpflichtendes `.dispose()` beim Unmount.
- **Race-Condition-sicheres Voting**: Transaktionale Serialisierung über `pg_advisory_xact_lock(hashtext(contest_id || ':' || voter_id))` + eindeutige DB-Constraints.
- **Deterministische Contest-Phasen**: Status (`UPCOMING`, `SUBMISSION`, `VOTING`, `CLOSED`) wird stets deterministisch aus `NOW()` und Zeitstempeln berechnet (kein fehleranfälliger Cronjob).
