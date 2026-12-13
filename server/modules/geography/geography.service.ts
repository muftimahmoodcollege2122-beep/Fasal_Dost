// ─────────────────────────────────────────────────────────────────────────────
// server/modules/geography/geography.service.ts
// Universal Administrative Geography Service (Country-aware, variable depth)
// ─────────────────────────────────────────────────────────────────────────────

import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  administrativeAreaNames,
  administrativeAreas,
  countries,
  type AdminHierarchyNode,
} from '../../../src/db/schema.ts';
import {
  AUTHORITATIVE_DATASET_REGISTRY,
  GLOBAL_ADMIN_AREAS_SEED,
  GLOBAL_COUNTRIES_SEED,
  type AdminAreaSeedSpec,
  type CountrySeedSpec,
  type GeoDatasetMetadata,
} from './datasets.registry';

// Map IANA timezones to ISO 3166-1 alpha-2 as a non-binding contextual country suggestion.
// Never uses application UI language alone to assume a user's country!
const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Asia/Karachi': 'PK',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'Europe/London': 'GB',
  'Asia/Shanghai': 'CN',
  'Asia/Urumqi': 'CN',
  'Asia/Chongqing': 'CN',
  'America/Sao_Paulo': 'BR',
  'America/Manaus': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'Asia/Jakarta': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Africa/Lagos': 'NG',
  'Europe/Paris': 'FR',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Asia/Singapore': 'SG',
  'Europe/Monaco': 'MC',
  'Europe/Madrid': 'ES',
  'Europe/Lisbon': 'PT',
  'America/Mexico_City': 'MX',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Europe/Berlin': 'DE',
  'Asia/Dhaka': 'BD',
  'Africa/Nairobi': 'KE',
  'Africa/Addis_Ababa': 'ET',
  'Africa/Cairo': 'EG',
  'Africa/Johannesburg': 'ZA',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Bangkok': 'TH',
  'Asia/Manila': 'PH',
  'Asia/Tokyo': 'JP',
  'Europe/Istanbul': 'TR',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'Pacific/Auckland': 'NZ',
};

export interface CountrySuggestionResult {
  suggestedCountryCode: string | null;
  country: typeof countries.$inferSelect | null;
  suggestionSource: 'cf_geo_header' | 'timezone' | 'locale_region_tag' | 'none';
}

export interface AdminAreaDto {
  id: number;
  canonicalUuid: string;
  countryCode: string;
  parentId: number | null;
  adminLevel: number | null;
  localAdminType: string;
  localOfficialName: string;
  englishName: string | null;
  displayName: string;
  iso3166_2Code: string | null;
  internationalSourceId: string | null;
  sourceDataset: string;
  sourceCode: string;
  centroidLat: string | null;
  centroidLng: string | null;
  boundaryGeoJson: Record<string, any> | null;
  dataVersion: string;
  lastUpdatedAt: Date | null;
}

export class GeographyService {
  private seededPromise: Promise<void> | null = null;

  public async ensureSeeded(): Promise<void> {
    if (!this.seededPromise) {
      this.seededPromise = this.runInitialSeed().catch((err) => {
        this.seededPromise = null;
        throw err;
      });
    }
    return this.seededPromise;
  }

  private async runInitialSeed(): Promise<void> {
    await this.upsertCountriesBatch(GLOBAL_COUNTRIES_SEED);
    await this.upsertAdminAreasBatch(GLOBAL_ADMIN_AREAS_SEED);
  }

  public async upsertCountriesBatch(
    records: CountrySeedSpec[]
  ): Promise<{ insertedOrUpdated: number }> {
    let count = 0;
    for (const c of records) {
      await db
        .insert(countries)
        .values({
          alpha2: c.alpha2.toUpperCase(),
          alpha3: c.alpha3.toUpperCase(),
          numericCode: c.numericCode,
          officialNameEn: c.officialNameEn,
          commonNameEn: c.commonNameEn,
          localName: c.localName,
          nativeScript: c.nativeScript,
          region: c.region,
          subregion: c.subregion,
          defaultLanguages: c.defaultLanguages,
          adminHierarchySchema: c.adminHierarchySchema,
          centroidLat: c.centroidLat,
          centroidLng: c.centroidLng,
          boundingBox: c.boundingBox,
          sourceDataset: c.sourceDataset,
          sourceId: c.sourceId,
          dataVersion: c.dataVersion,
          lastUpdatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: countries.alpha2,
          set: {
            officialNameEn: c.officialNameEn,
            commonNameEn: c.commonNameEn,
            localName: c.localName,
            adminHierarchySchema: c.adminHierarchySchema,
            centroidLat: c.centroidLat,
            centroidLng: c.centroidLng,
            boundingBox: c.boundingBox,
            dataVersion: c.dataVersion,
            lastUpdatedAt: new Date(),
          },
        });
      count++;
    }
    return { insertedOrUpdated: count };
  }

  /**
   * Idempotent hierarchical dataset importer.
   * Deduplicates using (countryCode, sourceDataset, sourceCode) so re-imports
   * or data version bumps update cleanly without duplicate records.
   */
  public async upsertAdminAreasBatch(
    records: AdminAreaSeedSpec[]
  ): Promise<{ processed: number; deduplicated: number }> {
    const keyToDbId = new Map<string, number>();
    let processed = 0;
    let deduplicated = 0;

    // Topological order: process roots first, then children
    const remaining = [...records];
    let guard = 0;
    while (remaining.length > 0 && guard < records.length + 5) {
      guard++;
      const batch = remaining.splice(0, remaining.length);
      for (const item of batch) {
        if (item.parentKey && !keyToDbId.has(item.parentKey)) {
          remaining.push(item);
          continue;
        }

        const parentId = item.parentKey ? keyToDbId.get(item.parentKey) ?? null : null;
        const countryCode = item.countryCode.toUpperCase();
        const canonicalUuid = `geo_${countryCode}_${item.sourceDataset}_${item.sourceCode}`;

        const existing = await db
          .select()
          .from(administrativeAreas)
          .where(
            and(
              eq(administrativeAreas.countryCode, countryCode),
              eq(administrativeAreas.sourceDataset, item.sourceDataset),
              eq(administrativeAreas.sourceCode, item.sourceCode)
            )
          )
          .limit(1);

        let areaId: number;
        if (existing.length > 0) {
          deduplicated++;
          const [updated] = await db
            .update(administrativeAreas)
            .set({
              parentId,
              adminLevel: item.adminLevel,
              localAdminType: item.localAdminType,
              localOfficialName: item.localOfficialName,
              englishName: item.englishName,
              iso3166_2Code: item.iso3166_2Code,
              internationalSourceId: item.internationalSourceId,
              centroidLat: item.centroidLat,
              centroidLng: item.centroidLng,
              boundaryGeoJson: item.boundaryGeoJson ?? null,
              dataVersion: item.dataVersion,
              lastUpdatedAt: new Date(),
            })
            .where(eq(administrativeAreas.id, existing[0].id))
            .returning();
          areaId = updated?.id ?? existing[0].id;
        } else {
          const [inserted] = await db
            .insert(administrativeAreas)
            .values({
              canonicalUuid,
              countryCode,
              parentId,
              adminLevel: item.adminLevel,
              localAdminType: item.localAdminType,
              localOfficialName: item.localOfficialName,
              englishName: item.englishName,
              iso3166_2Code: item.iso3166_2Code,
              internationalSourceId: item.internationalSourceId,
              sourceDataset: item.sourceDataset,
              sourceCode: item.sourceCode,
              centroidLat: item.centroidLat,
              centroidLng: item.centroidLng,
              boundaryGeoJson: item.boundaryGeoJson ?? null,
              dataVersion: item.dataVersion,
              lastUpdatedAt: new Date(),
            })
            .returning();
          areaId = inserted.id;
        }

        keyToDbId.set(item.key, areaId);
        processed++;

        if (item.localizedNames && item.localizedNames.length > 0) {
          for (const ln of item.localizedNames) {
            await db
              .insert(administrativeAreaNames)
              .values({
                areaId,
                languageCode: ln.languageCode,
                name: ln.name,
                script: ln.script ?? null,
                nameType: ln.nameType ?? 'display',
                isAuthoritative: ln.isAuthoritative ?? false,
                sourceDataset: item.sourceDataset,
                updatedAt: new Date(),
              })
              .onConflictDoUpdate({
                target: [
                  administrativeAreaNames.areaId,
                  administrativeAreaNames.languageCode,
                  administrativeAreaNames.nameType,
                ],
                set: {
                  name: ln.name,
                  script: ln.script ?? null,
                  isAuthoritative: ln.isAuthoritative ?? false,
                  updatedAt: new Date(),
                },
              });
          }
        }
      }
    }

    return { processed, deduplicated };
  }

  public getDatasetRegistry(): GeoDatasetMetadata[] {
    return AUTHORITATIVE_DATASET_REGISTRY;
  }

  public async listCountries(search?: string) {
    await this.ensureSeeded();
    const all = await db
      .select()
      .from(countries)
      .orderBy(asc(countries.commonNameEn));

    if (!search || !search.trim()) {
      return all.filter((c) => c.isActive !== false);
    }

    const q = search.trim().toLowerCase();
    return all.filter(
      (c) =>
        c.isActive !== false &&
        (c.alpha2.toLowerCase().includes(q) ||
          c.alpha3.toLowerCase().includes(q) ||
          c.commonNameEn.toLowerCase().includes(q) ||
          c.officialNameEn.toLowerCase().includes(q) ||
          c.localName.toLowerCase().includes(q))
    );
  }

  public async getCountryByCode(alpha2: string) {
    await this.ensureSeeded();
    const code = (alpha2 || '').trim().toUpperCase();
    if (!code) return null;
    const [row] = await db
      .select()
      .from(countries)
      .where(eq(countries.alpha2, code))
      .limit(1);
    return row || null;
  }

  /**
   * Suggests a country using available device context (CF geo IP header, IANA timezone,
   * or explicit BCP-47 region subtag like `pt-BR`), while NEVER inferring country from
   * bare application language alone (e.g. 'en', 'es', 'zh', 'hi', 'pt').
   */
  public async suggestCountryFromContext(ctx: {
    cfIpCountry?: string;
    timezone?: string;
    localeTag?: string;
  }): Promise<CountrySuggestionResult> {
    await this.ensureSeeded();

    const cfCode = ctx.cfIpCountry?.trim().toUpperCase();
    if (cfCode && cfCode.length === 2 && cfCode !== 'XX') {
      const country = await this.getCountryByCode(cfCode);
      if (country) {
        return {
          suggestedCountryCode: country.alpha2,
          country,
          suggestionSource: 'cf_geo_header',
        };
      }
    }

    const tz = ctx.timezone?.trim();
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      const country = await this.getCountryByCode(TIMEZONE_TO_COUNTRY[tz]);
      if (country) {
        return {
          suggestedCountryCode: country.alpha2,
          country,
          suggestionSource: 'timezone',
        };
      }
    }

    // Only examine explicit ISO 3166-1 region subtag (e.g. en-AU, pt-BR, zh-CN), NEVER bare language!
    const locale = ctx.localeTag?.trim();
    if (locale && locale.includes('-')) {
      const parts = locale.split(/[-_]/);
      const regionCandidate = parts.find((p) => /^[A-Z]{2}$/.test(p));
      if (regionCandidate) {
        const country = await this.getCountryByCode(regionCandidate);
        if (country) {
          return {
            suggestedCountryCode: country.alpha2,
            country,
            suggestionSource: 'locale_region_tag',
          };
        }
      }
    }

    return {
      suggestedCountryCode: null,
      country: null,
      suggestionSource: 'none',
    };
  }

  public async getAdministrativeAreas(params: {
    countryCode: string;
    parentId?: number | null;
    adminLevel?: number;
    search?: string;
    language?: string;
  }): Promise<AdminAreaDto[]> {
    await this.ensureSeeded();
    const countryCode = params.countryCode.trim().toUpperCase();
    const lang = (params.language || 'en').toLowerCase();
    const baseLang = lang.split('-')[0];

    const conditions: any[] = [eq(administrativeAreas.countryCode, countryCode)];
    if (params.parentId !== undefined) {
      if (params.parentId === null) {
        conditions.push(isNull(administrativeAreas.parentId));
      } else {
        conditions.push(eq(administrativeAreas.parentId, params.parentId));
      }
    }
    if (params.adminLevel !== undefined) {
      conditions.push(eq(administrativeAreas.adminLevel, params.adminLevel));
    }

    const rows = await db
      .select()
      .from(administrativeAreas)
      .where(and(...conditions))
      .orderBy(asc(administrativeAreas.adminLevel), asc(administrativeAreas.localOfficialName));

    const namesRows = await db.select().from(administrativeAreaNames);
    const namesByArea = new Map<number, typeof namesRows>();
    for (const nr of namesRows) {
      if (!namesByArea.has(nr.areaId)) namesByArea.set(nr.areaId, []);
      namesByArea.get(nr.areaId)!.push(nr);
    }

    let mapped: AdminAreaDto[] = rows.map((r) => {
      const altNames = namesByArea.get(r.id) || [];
      const langMatch =
        altNames.find((n) => n.languageCode === lang) ||
        altNames.find((n) => n.languageCode === baseLang);
      const displayName =
        langMatch?.name ||
        (baseLang === 'en' && r.englishName ? r.englishName : null) ||
        r.localOfficialName;

      return {
        id: r.id,
        canonicalUuid: r.canonicalUuid,
        countryCode: r.countryCode,
        parentId: r.parentId ?? null,
        adminLevel: r.adminLevel ?? null,
        localAdminType: r.localAdminType,
        localOfficialName: r.localOfficialName,
        englishName: r.englishName ?? null,
        displayName,
        iso3166_2Code: r.iso3166_2Code ?? null,
        internationalSourceId: r.internationalSourceId ?? null,
        sourceDataset: r.sourceDataset,
        sourceCode: r.sourceCode,
        centroidLat: r.centroidLat ?? null,
        centroidLng: r.centroidLng ?? null,
        boundaryGeoJson: r.boundaryGeoJson ?? null,
        dataVersion: r.dataVersion,
        lastUpdatedAt: r.lastUpdatedAt ?? null,
      };
    });

    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      mapped = mapped.filter(
        (a) =>
          a.localOfficialName.toLowerCase().includes(q) ||
          (a.englishName && a.englishName.toLowerCase().includes(q)) ||
          a.displayName.toLowerCase().includes(q) ||
          (a.iso3166_2Code && a.iso3166_2Code.toLowerCase().includes(q))
      );
    }

    return mapped;
  }

  public async getAreaHierarchyPath(areaId: number): Promise<AdminHierarchyNode[]> {
    await this.ensureSeeded();
    const chain: AdminHierarchyNode[] = [];
    const visited = new Set<number>();
    let currentId: number | null = areaId;

    while (currentId !== null && !visited.has(currentId)) {
      visited.add(currentId);
      const [area] = await db
        .select()
        .from(administrativeAreas)
        .where(eq(administrativeAreas.id, currentId))
        .limit(1);
      if (!area) break;

      chain.unshift({
        areaId: area.id,
        canonicalUuid: area.canonicalUuid,
        level: area.adminLevel ?? null,
        localType: area.localAdminType,
        localOfficialName: area.localOfficialName,
        englishName: area.englishName ?? null,
        iso3166_2Code: area.iso3166_2Code ?? null,
        sourceDataset: area.sourceDataset,
        sourceCode: area.sourceCode,
        isAuthoritative: true,
      });
      currentId = area.parentId ?? null;
    }

    return chain;
  }
}

export const geographyService = new GeographyService();
