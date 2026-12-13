// ─────────────────────────────────────────────────────────────────────────────
// src/db/schema.ts
// Single PostgreSQL database schema with clear domain module ownership
// Includes Global Administrative Geography, Farms, Image Locations & Geocoding
// ─────────────────────────────────────────────────────────────────────────────

import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  boolean,
  numeric,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export interface CountryAdminLevelSpec {
  level: number;
  localType: string;
  englishLabel: string;
  optional?: boolean;
}

export interface AdminHierarchyNode {
  areaId?: number;
  canonicalUuid?: string;
  level?: number | null;
  localType: string;
  localOfficialName: string;
  englishName?: string | null;
  iso3166_2Code?: string | null;
  sourceDataset?: string;
  sourceCode?: string;
  isAuthoritative?: boolean;
}

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 0: UNIVERSAL GEOGRAPHY & INTERNATIONAL GEOCODING DOMAIN
// ═════════════════════════════════════════════════════════════════════════════

export const countries = pgTable('countries', {
  alpha2: text('alpha2').primaryKey(), // ISO 3166-1 alpha-2 e.g. 'PK', 'US', 'CN'
  alpha3: text('alpha3').notNull().unique(), // ISO 3166-1 alpha-3 e.g. 'PAK', 'USA'
  numericCode: text('numeric_code').notNull(), // ISO 3166-1 numeric e.g. '586'
  officialNameEn: text('official_name_en').notNull(),
  commonNameEn: text('common_name_en').notNull(),
  localName: text('local_name').notNull(),
  nativeScript: text('native_script'),
  region: text('region'),
  subregion: text('subregion'),
  defaultLanguages: jsonb('default_languages').$type<string[]>().default([]),
  adminHierarchySchema: jsonb('admin_hierarchy_schema')
    .$type<CountryAdminLevelSpec[]>()
    .default([]),
  centroidLat: numeric('centroid_lat'),
  centroidLng: numeric('centroid_lng'),
  boundingBox: jsonb('bounding_box').$type<[number, number, number, number] | null>(),
  sourceDataset: text('source_dataset').default('ISO_3166_1').notNull(),
  sourceId: text('source_id').notNull(),
  dataVersion: text('data_version').default('2024.1').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  lastUpdatedAt: timestamp('last_updated_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const administrativeAreas = pgTable(
  'administrative_areas',
  {
    id: serial('id').primaryKey(),
    canonicalUuid: text('canonical_uuid').notNull().unique(),
    countryCode: text('country_code')
      .references(() => countries.alpha2, { onDelete: 'cascade' })
      .notNull(),
    parentId: integer('parent_id'), // Self-reference to administrative_areas.id (variable depth)
    adminLevel: integer('admin_level'), // Nullable: 1, 2, 3, 4... when defined
    localAdminType: text('local_admin_type').notNull(), // e.g. State, Province, Prefecture, Département, Município, LGA, Tehsil
    localOfficialName: text('local_official_name').notNull(), // Official endonym in local Unicode script
    englishName: text('english_name'), // Nullable English display name when available
    iso3166_2Code: text('iso3166_2_code'), // Nullable ISO 3166-2 subdivision code
    internationalSourceId: text('international_source_id'), // e.g. GAUL ADM code, UN SALB P-Code
    sourceDataset: text('source_dataset').notNull(), // 'ISO_3166_2' | 'FAO_GAUL_2024' | 'UN_SALB' | 'NATIONAL_AUTH' | 'MANUAL'
    sourceCode: text('source_code').notNull(), // Original identifier in source dataset
    centroidLat: numeric('centroid_lat'),
    centroidLng: numeric('centroid_lng'),
    boundaryGeoJson: jsonb('boundary_geo_json').$type<Record<string, any> | null>(),
    dataVersion: text('data_version').default('2024.1').notNull(),
    lastUpdatedAt: timestamp('last_updated_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_areas_country_source_idx').on(
      table.countryCode,
      table.sourceDataset,
      table.sourceCode
    ),
    index('admin_areas_country_parent_idx').on(table.countryCode, table.parentId),
  ]
);

export const administrativeAreaNames = pgTable(
  'administrative_area_names',
  {
    id: serial('id').primaryKey(),
    areaId: integer('area_id')
      .references(() => administrativeAreas.id, { onDelete: 'cascade' })
      .notNull(),
    languageCode: text('language_code').notNull(), // e.g. 'en', 'zh', 'hi', 'es', 'pt', 'ur', 'fr'
    name: text('name').notNull(),
    script: text('script'), // e.g. 'Latn', 'Hans', 'Deva', 'Arab'
    nameType: text('name_type').default('display').notNull(), // 'official' | 'endonym' | 'display' | 'variant' | 'abbreviation'
    isAuthoritative: boolean('is_authoritative').default(false).notNull(),
    sourceDataset: text('source_dataset'),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_area_names_unique_idx').on(
      table.areaId,
      table.languageCode,
      table.nameType
    ),
  ]
);

export const geocodingRecords = pgTable('geocoding_records', {
  id: serial('id').primaryKey(),
  recordUuid: text('record_uuid').notNull().unique(),
  userId: text('user_id').references(() => users.uid, { onDelete: 'set null' }),
  queryType: text('query_type').notNull(), // 'forward' | 'reverse' | 'search' | 'manual_correction'
  provider: text('provider').notNull(), // 'local-authoritative' | 'mapbox' | 'google' | 'opencage' | 'photon' | 'self-hosted-nominatim' | 'manual'
  queryText: text('query_text'),
  inputLat: numeric('input_lat'),
  inputLng: numeric('input_lng'),
  resolvedLat: numeric('resolved_lat'),
  resolvedLng: numeric('resolved_lng'),
  countryCode: text('country_code'),
  suggestedAdminHierarchy: jsonb('suggested_admin_hierarchy')
    .$type<AdminHierarchyNode[]>()
    .default([]),
  formattedSuggestion: text('formatted_suggestion'),
  isSuggestion: boolean('is_suggestion').default(true).notNull(),
  isAuthoritative: boolean('is_authoritative').default(false).notNull(),
  manuallyCorrected: boolean('manually_corrected').default(false).notNull(),
  correctedHierarchy: jsonb('corrected_hierarchy').$type<AdminHierarchyNode[] | null>(),
  attribution: text('attribution'),
  license: text('license'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 1: AUTH & IDENTITY DOMAIN (Shared cross-platform: Web, Android, iOS)
// ═════════════════════════════════════════════════════════════════════════════

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID (Web, Android, iOS)
  email: text('email'),
  phone: text('phone'),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  platform: text('platform').default('web'), // 'web' | 'android' | 'ios'
  role: text('role').default('farmer'), // 'farmer' | 'buyer' | 'agronomist' | 'admin'
  plan: text('plan').default('free').notNull(),
  billingCycle: text('billing_cycle').default('monthly'),
  subscriptionExpiresAt: timestamp('subscription_expires_at'),
  monthlyScanQuota: integer('monthly_scan_quota').default(0),
  monthlyScansUsed: integer('monthly_scans_used').default(0),
  subscriptionStartedAt: timestamp('subscription_started_at'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 2: FARMERS, RESIDENCE PROFILE & MULTI-FARM MANAGEMENT DOMAIN
// ═════════════════════════════════════════════════════════════════════════════

export const farmerProfiles = pgTable('farmer_profiles', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  phoneNumber: text('phone_number').notNull(),
  email: text('email'),
  profilePhotoUrl: text('profile_photo_url'),
  // Universal Farmer Residence / Profile Location (separate from farm locations)
  countryCode: text('country_code').references(() => countries.alpha2, {
    onDelete: 'set null',
  }),
  residenceAreaId: integer('residence_area_id').references(() => administrativeAreas.id, {
    onDelete: 'set null',
  }),
  residenceAdminHierarchy: jsonb('residence_admin_hierarchy')
    .$type<AdminHierarchyNode[]>()
    .default([]),
  residenceLabel: text('residence_label'),
  residenceLat: numeric('residence_lat'),
  residenceLng: numeric('residence_lng'),
  locationSkipped: boolean('location_skipped').default(false).notNull(),
  // Legacy Pakistan columns kept nullable for backward compatibility & migration
  province: text('province'),
  division: text('division'),
  district: text('district'),
  tehsil: text('tehsil'),
  village: text('village'),
  landSizeAcres: text('land_size_acres'),
  preferredLanguage: text('preferred_language').default('en'), // 'en' | 'zh' | 'hi' | 'es' | 'pt' (+ 'ur' | 'ar' legacy)
  ttsEnabled: boolean('tts_enabled').default(true).notNull(),
  notificationsEnabled: boolean('notifications_enabled').default(true).notNull(),
  primaryCrops: jsonb('primary_crops').$type<string[]>().default([]),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const farms = pgTable('farms', {
  id: serial('id').primaryKey(),
  farmCode: text('farm_code').notNull().unique(),
  farmerId: text('farmer_id')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  sizeValue: text('size_value'),
  sizeUnit: text('size_unit').default('hectares').notNull(), // 'hectares' | 'acres' | 'mu'
  crops: jsonb('crops').$type<string[]>().default([]),
  notes: text('notes'),
  isPrimary: boolean('is_primary').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const farmLocations = pgTable('farm_locations', {
  id: serial('id').primaryKey(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code')
    .references(() => countries.alpha2, { onDelete: 'restrict' })
    .notNull(),
  primaryAreaId: integer('primary_area_id').references(() => administrativeAreas.id, {
    onDelete: 'set null',
  }),
  adminHierarchy: jsonb('admin_hierarchy').$type<AdminHierarchyNode[]>().default([]),
  localityLabel: text('locality_label'),
  latitude: numeric('latitude'),
  longitude: numeric('longitude'),
  accuracyMeters: numeric('accuracy_meters'),
  boundaryGeoJson: jsonb('boundary_geo_json').$type<Record<string, any> | null>(),
  locationSource: text('location_source').default('manual_selection').notNull(), // 'device_gps' | 'manual_selection' | 'geocoding_suggestion' | 'unavailable'
  confirmedByUser: boolean('confirmed_by_user').default(false).notNull(),
  isCurrent: boolean('is_current').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 3: DIAGNOSTICS & CROP HEALTH DOMAIN
// ═════════════════════════════════════════════════════════════════════════════

export const diagnosticScans = pgTable('diagnostic_scans', {
  id: serial('id').primaryKey(),
  scanCode: text('scan_code').notNull().unique(),
  userId: text('user_id').references(() => users.uid, { onDelete: 'set null' }),
  farmId: integer('farm_id').references(() => farms.id, { onDelete: 'set null' }),
  clientIp: text('client_ip'),
  cropDetected: text('crop_detected').notNull(),
  isHealthy: boolean('is_healthy').notNull().default(false),
  overallConfidence: integer('overall_confidence').notNull().default(0),
  imageQuality: text('image_quality').notNull().default('good'), // 'good' | 'blurry' | 'unclear'
  preventionAdvice: text('prevention_advice'),
  countryCode: text('country_code'),
  locationProvince: text('location_province'),
  locationDistrict: text('location_district'),
  locationSource: text('location_source').default('unavailable'),
  imageCapturedAt: timestamp('image_captured_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const imageLocations = pgTable('image_locations', {
  id: serial('id').primaryKey(),
  scanId: integer('scan_id')
    .references(() => diagnosticScans.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id').references(() => farms.id, { onDelete: 'set null' }),
  latitude: numeric('latitude'),
  longitude: numeric('longitude'),
  accuracyMeters: numeric('accuracy_meters'),
  countryCode: text('country_code').references(() => countries.alpha2, {
    onDelete: 'set null',
  }),
  adminAreas: jsonb('admin_areas').$type<AdminHierarchyNode[]>().default([]),
  locationLabel: text('location_label'),
  imageCapturedAt: timestamp('image_captured_at'), // Preserved original image timestamp
  serverUploadedAt: timestamp('server_uploaded_at').defaultNow().notNull(), // Server upload timestamp kept separate
  originalTimezoneOffset: text('original_timezone_offset'), // e.g. '+05:00', '-03:00'
  locationSource: text('location_source').default('unavailable').notNull(), // 'device_gps' | 'image_exif_gps' | 'registered_farm' | 'manual_selection' | 'unavailable'
  exifMetadataPreserved: jsonb('exif_metadata_preserved').$type<Record<string, any> | null>(),
  userConsented: boolean('user_consented').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const diagnosticDiseases = pgTable('diagnostic_diseases', {
  id: serial('id').primaryKey(),
  scanId: integer('scan_id')
    .references(() => diagnosticScans.id, { onDelete: 'cascade' })
    .notNull(),
  diseaseName: text('disease_name').notNull(),
  severity: text('severity').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'critical'
  confidence: integer('confidence').notNull().default(0),
  description: text('description'),
  symptoms: jsonb('symptoms').$type<string[]>().default([]),
  treatment: jsonb('treatment').$type<string[]>().default([]),
  urgency: text('urgency'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 4: ADVISORY & MANDI INTELLIGENCE DOMAIN
// ═════════════════════════════════════════════════════════════════════════════

export const advisoryMandiRates = pgTable('advisory_mandi_rates', {
  id: serial('id').primaryKey(),
  crop: text('crop').notNull(),
  mandi: text('mandi').notNull(),
  province: text('province').notNull(),
  minPrice: numeric('min_price').notNull(),
  maxPrice: numeric('max_price').notNull(),
  modalPrice: numeric('modal_price').notNull(),
  unit: text('unit').notNull().default('per 40kg maund'),
  priceTrend: text('price_trend').notNull().default('stable'), // 'up' | 'down' | 'stable'
  changePercent: numeric('change_percent').default('0.0'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const advisoryWeatherAlerts = pgTable('advisory_weather_alerts', {
  id: serial('id').primaryKey(),
  alertCode: text('alert_code').notNull().unique(),
  severity: text('severity').notNull().default('info'), // 'info' | 'warning' | 'alert'
  title: text('title').notNull(),
  description: text('description').notNull(),
  affectedCrops: jsonb('affected_crops').$type<string[]>().default([]),
  recommendedAction: text('recommended_action').notNull(),
  issuedAt: timestamp('issued_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// MODULE 5: MARKETPLACE & SUBSCRIPTIONS DOMAIN
// ═════════════════════════════════════════════════════════════════════════════

export const marketplaceListings = pgTable('marketplace_listings', {
  id: serial('id').primaryKey(),
  listingCode: text('listing_code').notNull().unique(),
  sellerId: text('seller_id')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  farmerName: text('farmer_name').notNull(),
  farmerPhone: text('farmer_phone').notNull(),
  countryCode: text('country_code'),
  province: text('province').notNull(),
  district: text('district').notNull(),
  tehsil: text('tehsil'),
  village: text('village'),
  cropName: text('crop_name').notNull(),
  variety: text('variety'),
  quantity: text('quantity').notNull(),
  unit: text('unit').default('Kg').notNull(),
  pricePkr: numeric('price_pkr').notNull(),
  qualityGrade: text('quality_grade').default('Grade A').notNull(),
  harvestDate: text('harvest_date'),
  description: text('description'),
  images: jsonb('images').$type<string[]>().default([]),
  videos: jsonb('videos').$type<string[]>().default([]),
  isSellerVerified: boolean('is_seller_verified').default(false),
  sellerBadge: text('seller_badge').default('Verified Genuine Farmer'),
  status: text('status').default('available').notNull(),
  viewsCount: integer('views_count').default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => users.uid, { onDelete: 'cascade' }),
  clientIp: text('client_ip'),
  plan: text('plan').notNull(),
  billingCycle: text('billing_cycle').notNull(),
  amountPkr: integer('amount_pkr').notNull(),
  scansQuota: integer('scans_quota').notNull(),
  paymentMethod: text('payment_method').default('easypaisa').notNull(),
  paymentReference: text('payment_reference'),
  status: text('status').default('active').notNull(),
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// ═════════════════════════════════════════════════════════════════════════════
// DRIZZLE RELATIONS (Inter-module typed navigation)
// ═════════════════════════════════════════════════════════════════════════════

export const countriesRelations = relations(countries, ({ many }) => ({
  administrativeAreas: many(administrativeAreas),
}));

export const administrativeAreasRelations = relations(administrativeAreas, ({ one, many }) => ({
  country: one(countries, {
    fields: [administrativeAreas.countryCode],
    references: [countries.alpha2],
  }),
  parent: one(administrativeAreas, {
    fields: [administrativeAreas.parentId],
    references: [administrativeAreas.id],
  }),
  names: many(administrativeAreaNames),
}));

export const administrativeAreaNamesRelations = relations(administrativeAreaNames, ({ one }) => ({
  area: one(administrativeAreas, {
    fields: [administrativeAreaNames.areaId],
    references: [administrativeAreas.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  farmerProfile: one(farmerProfiles, {
    fields: [users.uid],
    references: [farmerProfiles.userId],
  }),
  farms: many(farms),
  scans: many(diagnosticScans),
}));

export const farmsRelations = relations(farms, ({ one, many }) => ({
  farmer: one(users, {
    fields: [farms.farmerId],
    references: [users.uid],
  }),
  locations: many(farmLocations),
}));

export const farmLocationsRelations = relations(farmLocations, ({ one }) => ({
  farm: one(farms, {
    fields: [farmLocations.farmId],
    references: [farms.id],
  }),
  country: one(countries, {
    fields: [farmLocations.countryCode],
    references: [countries.alpha2],
  }),
  primaryArea: one(administrativeAreas, {
    fields: [farmLocations.primaryAreaId],
    references: [administrativeAreas.id],
  }),
}));

export const diagnosticScansRelations = relations(diagnosticScans, ({ one, many }) => ({
  user: one(users, {
    fields: [diagnosticScans.userId],
    references: [users.uid],
  }),
  farm: one(farms, {
    fields: [diagnosticScans.farmId],
    references: [farms.id],
  }),
  imageLocation: one(imageLocations, {
    fields: [diagnosticScans.id],
    references: [imageLocations.scanId],
  }),
  diseases: many(diagnosticDiseases),
}));

export const imageLocationsRelations = relations(imageLocations, ({ one }) => ({
  scan: one(diagnosticScans, {
    fields: [imageLocations.scanId],
    references: [diagnosticScans.id],
  }),
  farm: one(farms, {
    fields: [imageLocations.farmId],
    references: [farms.id],
  }),
}));

export const diagnosticDiseasesRelations = relations(diagnosticDiseases, ({ one }) => ({
  scan: one(diagnosticScans, {
    fields: [diagnosticDiseases.scanId],
    references: [diagnosticScans.id],
  }),
}));
