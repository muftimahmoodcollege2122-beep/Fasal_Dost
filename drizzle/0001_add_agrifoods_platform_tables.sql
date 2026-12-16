-- 0001: formerly created 30 unused "Agrifoods platform" tables (orders, ledger, shipments, ...).
-- No screen or API ever used them, and its `countries` / `farms` tables clashed with the real ones
-- created in 0003, which made a fresh `db:migrate` fail. It is now a no-op; databases that already
-- ran the old version are cleaned up by 0003 (clash handling) and 0004 (drops unused empty tables).
SELECT 1;
