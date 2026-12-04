# Trikot-Bee — Cloudflare Connector Setup (Free Tier)

Mit diesem 5-Schritte-Leitfaden deployst du Trikot-Bee komplett auf **Cloudflare Workers + Static Assets**, **Cloudflare D1 (SQLite)** und **Cloudflare R2** — ohne Docker oder externen Server.

## 1. Bei Cloudflare anmelden
```bash
npx wrangler login
```

## 2. D1-Datenbank & R2-Bucket anlegen
```bash
npx wrangler d1 create trikot-bee-db
npx wrangler r2 bucket create trikot-bee-media
```
Die von `wrangler d1 create` ausgegebene `database_id` anschließend in [`wrangler.toml`](./wrangler.toml) unter `[[d1_databases]] -> database_id` eintragen.

## 3. Datenbank-Migrationen & Seed anwenden
```bash
npx wrangler d1 migrations apply trikot-bee-db --remote
```
*(Lokal für Tests: `pnpm db:migrate:local`)*

## 4. Production-Secrets setzen
```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put JWT_REFRESH_SECRET
```
Empfehlung: jeweils mindestens 32 zufällige Zeichen verwenden.

## 5. Bauen & deployen
```bash
pnpm deploy
```

---

## Lokaler Test mit Wrangler
1. `.dev.vars.example` nach `.dev.vars` kopieren (`COOKIE_SECURE=false` für `http://localhost`).
2. Lokale Migrationen anwenden und Worker inkl. Frontend-Assets starten:
```bash
pnpm db:migrate:local
pnpm dev:cf
```

## Cloudflare Free Tier Übersicht
- **Workers & Static Assets**: 100.000 Requests/Tag kostenlos, unbegrenzte statische Asset-Auslieferung.
- **D1 (SQLite)**: 5 GB Speicher, 5 Mio. Zeilen Lesezugriffe/Tag und 100.000 Schreibzugriffe/Tag kostenlos.
- **R2 Object Storage**: 10 GB Speicher, 1 Mio. Class-A- und 10 Mio. Class-B-Operationen/Monat kostenlos (kein Egress-Entgelt).
