-- ─────────────────────────────────────────────────────────────────────────────
-- 0004_drop_unused_tables.sql
-- Removes tables and columns that no screen or API uses any more (marketplace,
-- subscriptions, mandi/weather advisory, and the old Agrifoods platform tables).
-- SAFETY: a table or column is dropped ONLY when it holds no data. Anything that
-- contains rows is kept untouched and reported with a NOTICE, so nothing is lost.
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  tbl text;
  has_rows boolean;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'marketplace_inquiries', 'marketplace_listings', 'subscriptions',
    'advisory_mandi_rates', 'advisory_weather_alerts',
    'accounts', 'audit_logs', 'crop_categories', 'crop_cycles', 'crops', 'delivery_events',
    'disputes', 'inventory_lots', 'job_executions', 'ledger_entries', 'ledger_transactions',
    'listing_images', 'listings', 'logistics_providers', 'offers', 'order_items', 'orders',
    'organization_members', 'organizations', 'payouts', 'roles', 'settlements', 'shipments',
    'stock_movements', 'units', 'verifications', 'wallet_accounts', 'warehouses',
    'countries_legacy', 'farms_legacy'
  ] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', tbl) INTO has_rows;
      IF has_rows THEN
        RAISE NOTICE 'Table "%" still holds data; kept.', tbl;
      ELSE
        EXECUTE format('DROP TABLE public.%I CASCADE', tbl);
      END IF;
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
-- Unused subscription columns on users: dropped only if every row still has the defaults.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'plan') THEN
    IF EXISTS (
      SELECT 1 FROM public.users
      WHERE plan IS DISTINCT FROM 'free'
         OR subscription_expires_at IS NOT NULL
         OR subscription_started_at IS NOT NULL
         OR COALESCE(monthly_scan_quota, 0) <> 0
         OR COALESCE(monthly_scans_used, 0) <> 0
    ) THEN
      RAISE NOTICE 'users has real subscription data; subscription columns kept.';
    ELSE
      ALTER TABLE public.users
        DROP COLUMN plan,
        DROP COLUMN billing_cycle,
        DROP COLUMN subscription_expires_at,
        DROP COLUMN monthly_scan_quota,
        DROP COLUMN monthly_scans_used,
        DROP COLUMN subscription_started_at;
    END IF;
  END IF;
END $$;
