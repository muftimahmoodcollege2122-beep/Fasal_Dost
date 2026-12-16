# Database (PostgreSQL + Drizzle)

Source of truth: `src/db/schema.ts` (Drizzle). 11 tables, all used by the app:
`users`, `farmer_profiles`, `farms`, `farm_locations`, `diagnostic_scans`, `diagnostic_diseases`,
`image_locations`, `countries`, `administrative_areas`, `administrative_area_names`, `geocoding_records`.

## Migrations
- `npm run db:migrate` – apply migrations (needs `SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD`,
  or `DATABASE_URL`)
- Existing database (already has the original tables)? `db:migrate` detects it, records `0000_baseline` as
  applied without re-running it, then applies the rest. **Back up first.**
- `0001` is now a no-op (it used to create 30 unused "Agrifoods" tables).
- `0003` drops the old unused Agrifoods `countries` / `farms` tables if they are empty (otherwise renames them
  to `*_legacy`) before creating the real ones.
- `0004` drops the unused tables (marketplace, subscriptions, advisory, Agrifoods) and the unused subscription
  columns on `users`. **Only tables/columns that hold no data are dropped**; anything with data is kept and a
  NOTICE is printed.

## Automatic migrations on deploy (AWS)
The Docker image runs `scripts/docker-entrypoint.sh` on every start: it applies pending migrations, then starts the
server. If a migration fails the container exits non-zero, so the old healthy version keeps serving.
Works the same on Elastic Beanstalk (Docker), App Runner, ECS/Fargate, EC2 + docker compose.

Set these environment variables in AWS (never commit them):
| Variable | Meaning |
|---|---|
| SQL_HOST, SQL_DB_NAME | RDS endpoint and database name |
| SQL_USER, SQL_PASSWORD | app credentials |
| SQL_ADMIN_USER, SQL_ADMIN_PASSWORD | optional higher-privilege user for DDL (defaults to SQL_USER/SQL_PASSWORD) |
| SQL_SSL=true | required for RDS (PostgreSQL 15+ forces SSL) |
| SQL_PORT | optional, default 5432 |
| RUN_MIGRATIONS=false | optional, skip auto-migrate (default true) |

Safe with several containers starting together (Postgres advisory lock), waits/retries if the database is still
starting, and baselines an existing database automatically. Keep migrations backward-compatible (additive) so the
previous version keeps working while a rolling deploy is in progress. The DB user used for migrations needs
CREATE/ALTER rights on the `public` schema.
