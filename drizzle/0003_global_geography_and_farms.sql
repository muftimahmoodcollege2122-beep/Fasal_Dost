-- ─────────────────────────────────────────────────────────────────────────────
-- 0003_global_geography_and_farms.sql
-- Universal Administrative Geography, Multi-Farm Separation, Image Locations,
-- International Geocoding Audit Trail, and Backward-Compatible Pakistan Migration
-- ─────────────────────────────────────────────────────────────────────────────

-- Optional PostGIS spatial support (safe if PostGIS extension is unavailable)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS postgis;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PostGIS extension not available; spatial columns skipped and JSONB GeoJSON preserved.';
END $$;

-- 0. Databases that ran the old 0001 have unused Agrifoods `countries` / `farms` tables with the
--    same names. Drop them if empty, otherwise keep their data under a *_legacy name.
DO $$
DECLARE
  tbl text;
  marker_col text;
  is_empty boolean;
  r record;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['countries', 'farms'] LOOP
    marker_col := CASE tbl WHEN 'countries' THEN 'alpha2' ELSE 'farm_code' END;
    IF to_regclass('public.' || tbl) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = tbl AND column_name = marker_col
       )
    THEN
      EXECUTE format('SELECT NOT EXISTS (SELECT 1 FROM public.%I)', tbl) INTO is_empty;
      IF is_empty THEN
        EXECUTE format('DROP TABLE public.%I CASCADE', tbl);
      ELSE
        EXECUTE format('ALTER TABLE public.%I RENAME TO %I', tbl, tbl || '_legacy');
        FOR r IN SELECT conname FROM pg_constraint
                 WHERE conrelid = to_regclass('public.' || tbl || '_legacy') AND contype IN ('p', 'u')
        LOOP
          EXECUTE format('ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I', tbl || '_legacy', r.conname, r.conname || '_legacy');
        END LOOP;
        FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = tbl || '_legacy'
        LOOP
          EXECUTE format('ALTER INDEX public.%I RENAME TO %I', r.indexname, r.indexname || '_l');
        END LOOP;
        RAISE NOTICE 'Kept non-empty old table "%" as "%_legacy"', tbl, tbl;
      END IF;
    END IF;
  END LOOP;
END $$;

-- 1. ISO 3166-1 Countries
CREATE TABLE IF NOT EXISTS "countries" (
  "alpha2" text PRIMARY KEY NOT NULL,
  "alpha3" text NOT NULL UNIQUE,
  "numeric_code" text NOT NULL,
  "official_name_en" text NOT NULL,
  "common_name_en" text NOT NULL,
  "local_name" text NOT NULL,
  "native_script" text,
  "region" text,
  "subregion" text,
  "default_languages" jsonb DEFAULT '[]'::jsonb,
  "admin_hierarchy_schema" jsonb DEFAULT '[]'::jsonb,
  "centroid_lat" numeric,
  "centroid_lng" numeric,
  "bounding_box" jsonb,
  "source_dataset" text DEFAULT 'ISO_3166_1' NOT NULL,
  "source_id" text NOT NULL,
  "data_version" text DEFAULT '2024.1' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_updated_at" timestamp DEFAULT now(),
  "created_at" timestamp DEFAULT now()
);

-- 2. Variable-Depth Universal Administrative Areas
CREATE TABLE IF NOT EXISTS "administrative_areas" (
  "id" serial PRIMARY KEY NOT NULL,
  "canonical_uuid" text NOT NULL UNIQUE,
  "country_code" text NOT NULL REFERENCES "countries"("alpha2") ON DELETE CASCADE,
  "parent_id" integer REFERENCES "administrative_areas"("id") ON DELETE SET NULL,
  "admin_level" integer,
  "local_admin_type" text NOT NULL,
  "local_official_name" text NOT NULL,
  "english_name" text,
  "iso3166_2_code" text,
  "international_source_id" text,
  "source_dataset" text NOT NULL,
  "source_code" text NOT NULL,
  "centroid_lat" numeric,
  "centroid_lng" numeric,
  "boundary_geo_json" jsonb,
  "data_version" text DEFAULT '2024.1' NOT NULL,
  "last_updated_at" timestamp DEFAULT now(),
  "created_at" timestamp DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "admin_areas_country_source_idx"
  ON "administrative_areas" ("country_code", "source_dataset", "source_code");

CREATE INDEX IF NOT EXISTS "admin_areas_country_parent_idx"
  ON "administrative_areas" ("country_code", "parent_id");

-- Add PostGIS geometry column + GIST index when PostGIS is installed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
    ALTER TABLE "administrative_areas" ADD COLUMN IF NOT EXISTS "geom" geometry(Geometry, 4326);
    CREATE INDEX IF NOT EXISTS "admin_areas_geom_gist_idx"
      ON "administrative_areas" USING GIST ("geom");
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping PostGIS geom column creation on administrative_areas.';
END $$;

-- 3. Localized / Endonym Administrative Area Names
CREATE TABLE IF NOT EXISTS "administrative_area_names" (
  "id" serial PRIMARY KEY NOT NULL,
  "area_id" integer NOT NULL REFERENCES "administrative_areas"("id") ON DELETE CASCADE,
  "language_code" text NOT NULL,
  "name" text NOT NULL,
  "script" text,
  "name_type" text DEFAULT 'display' NOT NULL,
  "is_authoritative" boolean DEFAULT false NOT NULL,
  "source_dataset" text,
  "updated_at" timestamp DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "admin_area_names_unique_idx"
  ON "administrative_area_names" ("area_id", "language_code", "name_type");

-- 4. Adapt Farmer Profiles: remove mandatory Pakistan defaults & add residence fields
ALTER TABLE "farmer_profiles" ALTER COLUMN "province" DROP NOT NULL;
ALTER TABLE "farmer_profiles" ALTER COLUMN "province" DROP DEFAULT;
ALTER TABLE "farmer_profiles" ALTER COLUMN "preferred_language" SET DEFAULT 'en';
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "country_code" text REFERENCES "countries"("alpha2") ON DELETE SET NULL;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "residence_area_id" integer REFERENCES "administrative_areas"("id") ON DELETE SET NULL;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "residence_admin_hierarchy" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "residence_label" text;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "residence_lat" numeric;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "residence_lng" numeric;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "location_skipped" boolean DEFAULT false NOT NULL;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "tts_enabled" boolean DEFAULT true NOT NULL;
ALTER TABLE "farmer_profiles" ADD COLUMN IF NOT EXISTS "notifications_enabled" boolean DEFAULT true NOT NULL;

-- 5. Separate Farms & FarmLocations
CREATE TABLE IF NOT EXISTS "farms" (
  "id" serial PRIMARY KEY NOT NULL,
  "farm_code" text NOT NULL UNIQUE,
  "farmer_id" text NOT NULL REFERENCES "users"("uid") ON DELETE CASCADE,
  "name" text NOT NULL,
  "size_value" text,
  "size_unit" text DEFAULT 'hectares' NOT NULL,
  "crops" jsonb DEFAULT '[]'::jsonb,
  "notes" text,
  "is_primary" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "farm_locations" (
  "id" serial PRIMARY KEY NOT NULL,
  "farm_id" integer NOT NULL REFERENCES "farms"("id") ON DELETE CASCADE,
  "country_code" text NOT NULL REFERENCES "countries"("alpha2") ON DELETE RESTRICT,
  "primary_area_id" integer REFERENCES "administrative_areas"("id") ON DELETE SET NULL,
  "admin_hierarchy" jsonb DEFAULT '[]'::jsonb,
  "locality_label" text,
  "latitude" numeric,
  "longitude" numeric,
  "accuracy_meters" numeric,
  "boundary_geo_json" jsonb,
  "location_source" text DEFAULT 'manual_selection' NOT NULL,
  "confirmed_by_user" boolean DEFAULT false NOT NULL,
  "is_current" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
    ALTER TABLE "farm_locations" ADD COLUMN IF NOT EXISTS "geom" geometry(Point, 4326);
    CREATE INDEX IF NOT EXISTS "farm_locations_geom_gist_idx"
      ON "farm_locations" USING GIST ("geom");
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping PostGIS geom column creation on farm_locations.';
END $$;

-- 6. Diagnostic Scans & Image Locations
ALTER TABLE "diagnostic_scans" ADD COLUMN IF NOT EXISTS "farm_id" integer REFERENCES "farms"("id") ON DELETE SET NULL;
ALTER TABLE "diagnostic_scans" ADD COLUMN IF NOT EXISTS "country_code" text;
ALTER TABLE "diagnostic_scans" ADD COLUMN IF NOT EXISTS "location_source" text DEFAULT 'unavailable';
ALTER TABLE "diagnostic_scans" ADD COLUMN IF NOT EXISTS "image_captured_at" timestamp;

CREATE TABLE IF NOT EXISTS "image_locations" (
  "id" serial PRIMARY KEY NOT NULL,
  "scan_id" integer NOT NULL REFERENCES "diagnostic_scans"("id") ON DELETE CASCADE,
  "farm_id" integer REFERENCES "farms"("id") ON DELETE SET NULL,
  "latitude" numeric,
  "longitude" numeric,
  "accuracy_meters" numeric,
  "country_code" text REFERENCES "countries"("alpha2") ON DELETE SET NULL,
  "admin_areas" jsonb DEFAULT '[]'::jsonb,
  "location_label" text,
  "image_captured_at" timestamp,
  "server_uploaded_at" timestamp DEFAULT now() NOT NULL,
  "original_timezone_offset" text,
  "location_source" text DEFAULT 'unavailable' NOT NULL,
  "exif_metadata_preserved" jsonb,
  "user_consented" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now()
);

-- 7. Provider-Independent Geocoding Records
CREATE TABLE IF NOT EXISTS "geocoding_records" (
  "id" serial PRIMARY KEY NOT NULL,
  "record_uuid" text NOT NULL UNIQUE,
  "user_id" text REFERENCES "users"("uid") ON DELETE SET NULL,
  "query_type" text NOT NULL,
  "provider" text NOT NULL,
  "query_text" text,
  "input_lat" numeric,
  "input_lng" numeric,
  "resolved_lat" numeric,
  "resolved_lng" numeric,
  "country_code" text,
  "suggested_admin_hierarchy" jsonb DEFAULT '[]'::jsonb,
  "formatted_suggestion" text,
  "is_suggestion" boolean DEFAULT true NOT NULL,
  "is_authoritative" boolean DEFAULT false NOT NULL,
  "manually_corrected" boolean DEFAULT false NOT NULL,
  "corrected_hierarchy" jsonb,
  "attribution" text,
  "license" text,
  "created_at" timestamp DEFAULT now()
);

ALTER TABLE "marketplace_listings" ADD COLUMN IF NOT EXISTS "country_code" text;

-- ─────────────────────────────────────────────────────────────────────────────
-- BACKWARD-COMPATIBLE MIGRATION OF EXISTING PAKISTAN RECORDS
-- Preserves existing farmer_profiles and diagnostic_scans without breaking users
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO "countries" (
  "alpha2", "alpha3", "numeric_code", "official_name_en", "common_name_en",
  "local_name", "native_script", "region", "subregion",
  "default_languages", "admin_hierarchy_schema", "centroid_lat", "centroid_lng",
  "source_dataset", "source_id", "data_version"
)
VALUES (
  'PK', 'PAK', '586', 'Islamic Republic of Pakistan', 'Pakistan',
  'پاکستان', 'Arab', 'Asia', 'Southern Asia',
  '["ur","en"]'::jsonb,
  '[{"level":1,"localType":"Province / Territory","englishLabel":"Province"},{"level":2,"localType":"Division","englishLabel":"Division","optional":true},{"level":3,"localType":"District","englishLabel":"District"},{"level":4,"localType":"Tehsil","englishLabel":"Tehsil","optional":true}]'::jsonb,
  30.3753, 69.3451, 'ISO_3166_1', 'PK', '2024.1'
)
ON CONFLICT ("alpha2") DO NOTHING;

-- Backfill country_code & residence_admin_hierarchy on existing Pakistan farmer_profiles
UPDATE "farmer_profiles"
SET
  "country_code" = COALESCE("country_code", 'PK'),
  "residence_label" = COALESCE(
    "residence_label",
    NULLIF(TRIM(BOTH ', ' FROM CONCAT_WS(', ', NULLIF("village", ''), NULLIF("tehsil", ''), NULLIF("district", ''), NULLIF("province", ''))), '')
  ),
  "residence_admin_hierarchy" = CASE
    WHEN jsonb_array_length(COALESCE("residence_admin_hierarchy", '[]'::jsonb)) = 0
      AND ("province" IS NOT NULL OR "district" IS NOT NULL)
    THEN (
      SELECT COALESCE(jsonb_agg(node), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object('level', 1, 'localType', 'Province', 'localOfficialName', "province", 'englishName', "province", 'isAuthoritative', false) AS node
        WHERE "province" IS NOT NULL AND "province" <> ''
        UNION ALL
        SELECT jsonb_build_object('level', 2, 'localType', 'District', 'localOfficialName', "district", 'englishName', "district", 'isAuthoritative', false)
        WHERE "district" IS NOT NULL AND "district" <> ''
        UNION ALL
        SELECT jsonb_build_object('level', 3, 'localType', 'Tehsil', 'localOfficialName', "tehsil", 'englishName', "tehsil", 'isAuthoritative', false)
        WHERE "tehsil" IS NOT NULL AND "tehsil" <> ''
      ) nodes
    )
    ELSE COALESCE("residence_admin_hierarchy", '[]'::jsonb)
  END
WHERE "province" IS NOT NULL AND "province" <> '';

-- Create migrated primary farm + farm_location rows for legacy farmer_profiles that have no farms yet
INSERT INTO "farms" ("farm_code", "farmer_id", "name", "size_value", "size_unit", "crops", "is_primary")
SELECT
  'FARM-LEGACY-' || fp."id"::text,
  fp."user_id",
  COALESCE(NULLIF(fp."village", ''), NULLIF(fp."district", ''), 'Primary Farm'),
  NULLIF(fp."land_size_acres", ''),
  'acres',
  COALESCE(fp."primary_crops", '[]'::jsonb),
  true
FROM "farmer_profiles" fp
WHERE (fp."province" IS NOT NULL AND fp."province" <> '')
  AND NOT EXISTS (SELECT 1 FROM "farms" f WHERE f."farmer_id" = fp."user_id")
ON CONFLICT ("farm_code") DO NOTHING;

INSERT INTO "farm_locations" ("farm_id", "country_code", "admin_hierarchy", "locality_label", "location_source", "confirmed_by_user")
SELECT
  f."id",
  COALESCE(fp."country_code", 'PK'),
  COALESCE(fp."residence_admin_hierarchy", '[]'::jsonb),
  NULLIF(fp."village", ''),
  'manual_selection',
  true
FROM "farms" f
JOIN "farmer_profiles" fp ON fp."user_id" = f."farmer_id"
WHERE f."farm_code" = 'FARM-LEGACY-' || fp."id"::text
  AND NOT EXISTS (SELECT 1 FROM "farm_locations" fl WHERE fl."farm_id" = f."id");

-- Backfill legacy diagnostic_scans into image_locations safely
UPDATE "diagnostic_scans"
SET
  "country_code" = COALESCE("country_code", CASE WHEN "location_province" IS NOT NULL AND "location_province" <> '' THEN 'PK' ELSE NULL END),
  "location_source" = COALESCE("location_source", 'unavailable')
WHERE "country_code" IS NULL;

INSERT INTO "image_locations" ("scan_id", "country_code", "admin_areas", "location_label", "server_uploaded_at", "location_source", "user_consented")
SELECT
  ds."id",
  ds."country_code",
  CASE
    WHEN ds."location_province" IS NOT NULL AND ds."location_province" <> ''
    THEN jsonb_build_array(
      jsonb_build_object('level', 1, 'localType', 'Province', 'localOfficialName', ds."location_province", 'englishName', ds."location_province")
    )
    ELSE '[]'::jsonb
  END,
  NULLIF(TRIM(BOTH ', ' FROM CONCAT_WS(', ', NULLIF(ds."location_district", ''), NULLIF(ds."location_province", ''))), ''),
  COALESCE(ds."created_at", now()),
  CASE WHEN ds."location_province" IS NOT NULL AND ds."location_province" <> '' THEN 'manual_selection' ELSE 'unavailable' END,
  false
FROM "diagnostic_scans" ds
WHERE NOT EXISTS (SELECT 1 FROM "image_locations" il WHERE il."scan_id" = ds."id");
