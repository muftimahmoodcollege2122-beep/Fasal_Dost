# FasalDost Delivery Architecture

FasalDost ships across three independent release tracks so mobile, web, and backend updates deploy safely without blocking one another.

| Target | Delivery Stack | Strategy | Trigger |
| :--- | :--- | :--- | :--- |
| **Android & iOS** | **EAS Build + EAS Update** | Store binaries (`.aab` / `.ipa`) for initial installs and native/SDK changes; OTA JS updates gated by `runtimeVersion: { policy: "fingerprint" }`. | `mobile/**` |
| **Web** | **Vite Build + CDN Deployment** | Immutable hashed `/assets/*` (`max-age=31536000`) + uncached `index.html`, `version.json`, and stamped `sw.js` (`no-store`) so users seamlessly load new deploys. | `src/**`, `public/**`, `vite.config.ts` |
| **Backend** | **NestJS + CI/CD** | Advisory-locked Drizzle SQL migrations (`scripts/db-migrate.ts`) run before traffic shifts, paired with graceful `SIGTERM`/`SIGINT` connection draining and `/api/health` readiness probes. | `server/**`, `src/db/**`, `drizzle/**`, `server.ts`, `Dockerfile` |

---

## 1. Android & iOS (EAS Build + EAS Update)
- **Store Binaries** (`mobile/eas.json` `production` profile):
  - `cd mobile && npm run build:android` (Play Store `.aab`)
  - `cd mobile && npm run build:ios` (App Store `.ipa`)
  - Required whenever native dependencies, permissions, or `mobile/app.json` plugins change.
- **Compatible JS OTA Updates** (`mobile/components/OtaUpdateBanner.tsx` + `expo-updates`):
  - `cd mobile && npm run ota:production -- "Your release note"`
  - `runtimeVersion.policy` is set to `fingerprint` in `mobile/app.json`, guaranteeing incompatible JS bundles are never sent to older native binaries.

## 2. Web (Vite Build + CDN Deployment)
- **Build & Stamping** (`vite.config.ts`):
  - `npm run build:web` compiles `dist/`, defines `__APP_BUILD__`, stamps `dist/version.json`, and stamps `BUILD_ID` inside `dist/sw.js`.
  - Set `VITE_CDN_BASE_URL` when serving assets from a dedicated CDN origin.
- **Cache Headers** (`public/_headers` and `server.ts`):
  - `index.html`, `sw.js`, `version.json`, and `manifest.webmanifest` are served `no-store`.
  - `/assets/*` are served `public, max-age=31536000, immutable`.

## 3. Backend (NestJS + CI/CD Rolling Deployments)
- **Database Migrations** (`scripts/db-migrate.ts` & `scripts/docker-entrypoint.sh`):
  - Uses PostgreSQL advisory locking (`pg_advisory_lock(727274)`) so concurrent rolling containers serialize cleanly.
  - Supports `DATABASE_URL` or `SQL_HOST`/`SQL_USER`/`SQL_PASSWORD`/`SQL_DB_NAME`.
  - Always write **backward-compatible migrations** (add nullable columns / expand before contracting) so old and new backend containers can coexist during rolling updates.
- **Rolling Readiness & Draining** (`server.ts` + `Dockerfile`):
  - Startup verifies PostgreSQL, Redis, and durable S3 storage before binding traffic in production.
  - Container `HEALTHCHECK` polls `GET /api/health` (returns HTTP 503 if dependencies fail in production).
  - On `SIGTERM`/`SIGINT`, NestJS drains active HTTP requests and closes PostgreSQL and Redis pools cleanly before exit.
