// ─────────────────────────────────────────────────────────────────────────────
// server/modules/geocoding/geocoding.service.ts
// Configurable International Geocoding Engine (Forward, Reverse, Search, Audit)
// Refuses unrestricted public Nominatim endpoints in production; respects limits.
// ─────────────────────────────────────────────────────────────────────────────

import { db } from '../../../src/db/index.ts';
import {
  administrativeAreas,
  countries,
  geocodingRecords,
  type AdminHierarchyNode,
} from '../../../src/db/schema.ts';
import { geographyService } from '../geography/geography.service';
import type {
  ForwardGeocodeResponse,
  GeocodingCandidate,
  GeocodingProviderName,
  IGeocodingProvider,
  ReverseGeocodeResponse,
} from './geocoding.types';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInBoundingBox(
  lat: number,
  lng: number,
  bbox?: [number, number, number, number] | null
): boolean {
  if (!bbox || bbox.length !== 4) return false;
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

/**
 * Local Authoritative Index Provider
 * Searches canonical Countries + AdministrativeAreas stored in PostgreSQL
 * and provides offline-resilient forward/reverse/place matching.
 */
export class LocalAuthoritativeGeocodingProvider implements IGeocodingProvider {
  public readonly name: GeocodingProviderName = 'local-authoritative';
  public readonly attribution = 'FasalDost Authoritative Geography Index (ISO 3166, FAO GAUL, UN SALB, National Authorities)';
  public readonly license = 'Open Geospatial Standards & National Open Data';

  public async forwardGeocode(
    query: string,
    opts?: { countryCode?: string; language?: string; limit?: number }
  ): Promise<GeocodingCandidate[]> {
    await geographyService.ensureSeeded();
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];

    const limit = Math.min(Math.max(opts?.limit || 8, 1), 25);
    const allCountries = await db.select().from(countries);
    const countryMap = new Map(allCountries.map((c) => [c.alpha2, c]));
    const allAreas = await db.select().from(administrativeAreas);

    const candidates: Array<{ score: number; item: GeocodingCandidate }> = [];

    for (const area of allAreas) {
      if (opts?.countryCode && area.countryCode !== opts.countryCode.toUpperCase()) {
        continue;
      }

      const localLower = area.localOfficialName.toLowerCase();
      const engLower = (area.englishName || '').toLowerCase();
      const isoLower = (area.iso3166_2Code || '').toLowerCase();
      const country = countryMap.get(area.countryCode);
      const countryLower = (country?.commonNameEn || '').toLowerCase();
      const combined = `${localLower} ${engLower} ${isoLower} ${countryLower}`;

      if (!combined.includes(q) && !q.split(/\s+/).every((tok) => combined.includes(tok))) {
        continue;
      }

      const lat = area.centroidLat ? Number(area.centroidLat) : Number(country?.centroidLat || 0);
      const lng = area.centroidLng ? Number(area.centroidLng) : Number(country?.centroidLng || 0);
      const hierarchy = await geographyService.getAreaHierarchyPath(area.id);
      const formattedHierarchy = hierarchy
        .map((n) => n.englishName || n.localOfficialName)
        .reverse()
        .join(', ');

      const exactBoost = localLower === q || engLower === q || isoLower === q ? 0.95 : 0.78;
      candidates.push({
        score: exactBoost + (area.adminLevel || 1) * 0.01,
        item: {
          id: area.canonicalUuid,
          formattedPlace: [formattedHierarchy, country?.commonNameEn].filter(Boolean).join(', '),
          countryCode: area.countryCode,
          countryName: country?.commonNameEn || area.countryCode,
          latitude: lat,
          longitude: lng,
          adminHierarchy: hierarchy,
          localityLabel: area.englishName || area.localOfficialName,
          confidence: exactBoost,
          isSuggestion: true,
          isAuthoritative: false,
          provider: this.name,
        },
      });
    }

    // Also allow country-level search match when query matches country name
    for (const country of allCountries) {
      if (opts?.countryCode && country.alpha2 !== opts.countryCode.toUpperCase()) continue;
      if (
        country.commonNameEn.toLowerCase().includes(q) ||
        country.localName.toLowerCase().includes(q) ||
        country.alpha2.toLowerCase() === q
      ) {
        candidates.push({
          score: 0.65,
          item: {
            id: `country_${country.alpha2}`,
            formattedPlace: `${country.commonNameEn} (${country.localName})`,
            countryCode: country.alpha2,
            countryName: country.commonNameEn,
            latitude: Number(country.centroidLat || 0),
            longitude: Number(country.centroidLng || 0),
            adminHierarchy: [],
            localityLabel: null,
            confidence: 0.65,
            isSuggestion: true,
            isAuthoritative: false,
            provider: this.name,
          },
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, limit).map((c) => c.item);
  }

  public async reverseGeocode(
    latitude: number,
    longitude: number
  ): Promise<GeocodingCandidate | null> {
    await geographyService.ensureSeeded();
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

    const allCountries = await db.select().from(countries);
    const matchingCountries = allCountries.filter((c) =>
      pointInBoundingBox(latitude, longitude, c.boundingBox)
    );

    const allAreas = await db.select().from(administrativeAreas);
    const scopedAreas =
      matchingCountries.length > 0
        ? allAreas.filter((a) => matchingCountries.some((mc) => mc.alpha2 === a.countryCode))
        : allAreas;

    let bestArea: (typeof allAreas)[number] | null = null;
    let bestDistanceKm = Infinity;

    for (const area of scopedAreas) {
      if (!area.centroidLat || !area.centroidLng) continue;
      const d = haversineKm(
        latitude,
        longitude,
        Number(area.centroidLat),
        Number(area.centroidLng)
      );
      // Prefer deeper administrative level within close radius (<350km)
      const levelPenalty = (area.adminLevel || 1) === 1 ? 35 : 0;
      if (d + levelPenalty < bestDistanceKm) {
        bestDistanceKm = d + levelPenalty;
        bestArea = area;
      }
    }

    if (bestArea && bestDistanceKm < 800) {
      const country = allCountries.find((c) => c.alpha2 === bestArea!.countryCode);
      const hierarchy = await geographyService.getAreaHierarchyPath(bestArea.id);
      const formatted = [
        ...hierarchy.map((n) => n.englishName || n.localOfficialName).reverse(),
        country?.commonNameEn,
      ]
        .filter(Boolean)
        .join(', ');

      const confidence = bestDistanceKm < 60 ? 0.86 : bestDistanceKm < 250 ? 0.68 : 0.45;
      return {
        id: bestArea.canonicalUuid,
        formattedPlace: formatted,
        countryCode: bestArea.countryCode,
        countryName: country?.commonNameEn || bestArea.countryCode,
        latitude,
        longitude,
        adminHierarchy: hierarchy,
        localityLabel: bestArea.englishName || bestArea.localOfficialName,
        confidence,
        isSuggestion: true,
        isAuthoritative: false,
        provider: this.name,
      };
    }

    if (matchingCountries.length > 0) {
      // Pick closest bounding-box country centroid
      matchingCountries.sort((a, b) => {
        const da = haversineKm(latitude, longitude, Number(a.centroidLat || 0), Number(a.centroidLng || 0));
        const dbDist = haversineKm(latitude, longitude, Number(b.centroidLat || 0), Number(b.centroidLng || 0));
        return da - dbDist;
      });
      const c = matchingCountries[0];
      return {
        id: `country_${c.alpha2}`,
        formattedPlace: c.commonNameEn,
        countryCode: c.alpha2,
        countryName: c.commonNameEn,
        latitude,
        longitude,
        adminHierarchy: [],
        localityLabel: null,
        confidence: 0.4,
        isSuggestion: true,
        isAuthoritative: false,
        provider: this.name,
      };
    }

    return null;
  }
}

/**
 * Self-hosted Nominatim / Photon HTTP Provider with strict rate limiting and
 * explicit refusal of the unrestricted public nominatim.openstreetmap.org endpoint.
 */
export class ConfigurableHttpGeocodingProvider implements IGeocodingProvider {
  public readonly name: GeocodingProviderName;
  public readonly attribution: string;
  public readonly license: string;
  private lastRequestAt = 0;

  constructor(
    private readonly providerType: 'mapbox' | 'google' | 'opencage' | 'self-hosted-nominatim',
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly minIntervalMs = 1100
  ) {
    if (
      providerType === 'self-hosted-nominatim' &&
      /nominatim\.openstreetmap\.org/i.test(baseUrl)
    ) {
      throw new Error(
        'Public nominatim.openstreetmap.org endpoint is prohibited for commercial production. Configure a self-hosted Nominatim URL or commercial provider.'
      );
    }

    this.name = providerType;
    if (providerType === 'mapbox') {
      this.attribution = '© Mapbox © OpenStreetMap';
      this.license = 'Mapbox Geocoding API Commercial License';
    } else if (providerType === 'google') {
      this.attribution = 'Powered by Google Maps Platform';
      this.license = 'Google Maps Platform Terms of Service';
    } else if (providerType === 'opencage') {
      this.attribution = '© OpenCage GmbH © OpenStreetMap contributors';
      this.license = 'OpenCage Commercial Geocoding License';
    } else {
      this.attribution = '© OpenStreetMap contributors (Self-Hosted Nominatim)';
      this.license = 'ODbL 1.0';
    }
  }

  private async throttle(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < this.minIntervalMs) {
      await new Promise((r) => setTimeout(r, this.minIntervalMs - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  public async forwardGeocode(
    query: string,
    opts?: { countryCode?: string; language?: string; limit?: number }
  ): Promise<GeocodingCandidate[]> {
    await this.throttle();
    const limit = Math.min(opts?.limit || 6, 10);
    const lang = opts?.language || 'en';
    let url = '';

    if (this.providerType === 'mapbox') {
      const cc = opts?.countryCode ? `&country=${encodeURIComponent(opts.countryCode)}` : '';
      url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${encodeURIComponent(this.apiKey)}&limit=${limit}&language=${encodeURIComponent(lang)}${cc}`;
    } else if (this.providerType === 'opencage') {
      const cc = opts?.countryCode ? `&countrycode=${encodeURIComponent(opts.countryCode.toLowerCase())}` : '';
      url = `https://api.opencagedata.com/geocode/v1/json?q=${encodeURIComponent(query)}&key=${encodeURIComponent(this.apiKey)}&limit=${limit}&language=${encodeURIComponent(lang)}${cc}`;
    } else if (this.providerType === 'google') {
      const cc = opts?.countryCode ? `&components=country:${encodeURIComponent(opts.countryCode)}` : '';
      url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${encodeURIComponent(this.apiKey)}&language=${encodeURIComponent(lang)}${cc}`;
    } else {
      const cc = opts?.countryCode ? `&countrycodes=${encodeURIComponent(opts.countryCode.toLowerCase())}` : '';
      url = `${this.baseUrl.replace(/\/$/, '')}/search?format=jsonv2&addressdetails=1&limit=${limit}&q=${encodeURIComponent(query)}&accept-language=${encodeURIComponent(lang)}${cc}`;
    }

    const res = await fetch(url, {
      headers: { 'User-Agent': 'FasalDost-Agritech/2.0 (self-hosted geocoding client)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      throw new Error(`Geocoding provider ${this.providerType} failed with HTTP ${res.status}`);
    }
    const json: any = await res.json();

    if (this.providerType === 'mapbox') {
      return (json.features || []).map((f: any) => ({
        id: f.id,
        formattedPlace: f.place_name,
        countryCode:
          f.context?.find((c: any) => c.id?.startsWith('country'))?.short_code?.toUpperCase() || null,
        latitude: Number(f.center?.[1] ?? 0),
        longitude: Number(f.center?.[0] ?? 0),
        adminHierarchy: (f.context || [])
          .filter((c: any) => !c.id?.startsWith('country'))
          .map((c: any, idx: number) => ({
            level: idx + 1,
            localType: c.id?.split('.')[0] || 'area',
            localOfficialName: c.text,
            englishName: c.text,
            isAuthoritative: false,
          })),
        localityLabel: f.text || null,
        confidence: typeof f.relevance === 'number' ? f.relevance : 0.7,
        isSuggestion: true as const,
        isAuthoritative: false as const,
        provider: this.name,
      }));
    }

    if (this.providerType === 'opencage') {
      return (json.results || []).map((r: any, idx: number) => ({
        id: `opencage_${idx}_${r.geometry?.lat}_${r.geometry?.lng}`,
        formattedPlace: r.formatted,
        countryCode: r.components?.['ISO_3166-1_alpha-2']?.toUpperCase() || null,
        countryName: r.components?.country || null,
        latitude: Number(r.geometry?.lat ?? 0),
        longitude: Number(r.geometry?.lng ?? 0),
        adminHierarchy: [r.components?.state, r.components?.county, r.components?.municipality || r.components?.town || r.components?.village]
          .filter(Boolean)
          .map((val: string, lIdx: number) => ({
            level: lIdx + 1,
            localType: lIdx === 0 ? 'Administrative Region' : lIdx === 1 ? 'Subdivision' : 'Locality',
            localOfficialName: val,
            englishName: val,
            isAuthoritative: false,
          })),
        localityLabel: r.components?.village || r.components?.town || r.components?.city || null,
        confidence: typeof r.confidence === 'number' ? Math.min(1, r.confidence / 10) : 0.7,
        isSuggestion: true as const,
        isAuthoritative: false as const,
        provider: this.name,
      }));
    }

    if (this.providerType === 'google') {
      return (json.results || []).map((r: any) => {
        const comps = r.address_components || [];
        const countryComp = comps.find((c: any) => c.types?.includes('country'));
        const adminNodes: AdminHierarchyNode[] = comps
          .filter((c: any) =>
            c.types?.some((t: string) => t.startsWith('administrative_area_level_') || t === 'locality')
          )
          .map((c: any, idx: number) => ({
            level: idx + 1,
            localType: c.types[0],
            localOfficialName: c.long_name,
            englishName: c.long_name,
            isAuthoritative: false,
          }));
        return {
          id: r.place_id,
          formattedPlace: r.formatted_address,
          countryCode: countryComp?.short_name?.toUpperCase() || null,
          countryName: countryComp?.long_name || null,
          latitude: Number(r.geometry?.location?.lat ?? 0),
          longitude: Number(r.geometry?.location?.lng ?? 0),
          adminHierarchy: adminNodes,
          localityLabel: comps.find((c: any) => c.types?.includes('locality'))?.long_name || null,
          confidence: 0.8,
          isSuggestion: true as const,
          isAuthoritative: false as const,
          provider: this.name,
        };
      });
    }

    return (Array.isArray(json) ? json : []).map((r: any) => ({
      id: `nom_${r.place_id}`,
      formattedPlace: r.display_name,
      countryCode: r.address?.country_code?.toUpperCase() || null,
      countryName: r.address?.country || null,
      latitude: Number(r.lat),
      longitude: Number(r.lon),
      adminHierarchy: [
        r.address?.state || r.address?.region,
        r.address?.county || r.address?.state_district,
        r.address?.municipality || r.address?.town || r.address?.village,
      ]
        .filter(Boolean)
        .map((val: string, idx: number) => ({
          level: idx + 1,
          localType: idx === 0 ? 'Region' : idx === 1 ? 'Subdivision' : 'Locality',
          localOfficialName: val,
          englishName: val,
          isAuthoritative: false,
        })),
      localityLabel: r.address?.village || r.address?.town || r.address?.city || null,
      confidence: 0.72,
      isSuggestion: true as const,
      isAuthoritative: false as const,
      provider: this.name,
    }));
  }

  public async reverseGeocode(
    latitude: number,
    longitude: number,
    opts?: { language?: string }
  ): Promise<GeocodingCandidate | null> {
    await this.throttle();
    const lang = opts?.language || 'en';
    let url = '';

    if (this.providerType === 'mapbox') {
      url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${longitude},${latitude}.json?access_token=${encodeURIComponent(this.apiKey)}&language=${encodeURIComponent(lang)}`;
    } else if (this.providerType === 'opencage') {
      url = `https://api.opencagedata.com/geocode/v1/json?q=${latitude}+${longitude}&key=${encodeURIComponent(this.apiKey)}&language=${encodeURIComponent(lang)}`;
    } else if (this.providerType === 'google') {
      url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(this.apiKey)}&language=${encodeURIComponent(lang)}`;
    } else {
      url = `${this.baseUrl.replace(/\/$/, '')}/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=${encodeURIComponent(lang)}`;
    }

    const res = await fetch(url, {
      headers: { 'User-Agent': 'FasalDost-Agritech/2.0 (self-hosted geocoding client)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      throw new Error(`Reverse geocoding failed with HTTP ${res.status}`);
    }
    const json: any = await res.json();

    if (this.providerType === 'self-hosted-nominatim') {
      if (!json || json.error) return null;
      return {
        id: `nom_rev_${json.place_id || Date.now()}`,
        formattedPlace: json.display_name,
        countryCode: json.address?.country_code?.toUpperCase() || null,
        countryName: json.address?.country || null,
        latitude,
        longitude,
        adminHierarchy: [
          json.address?.state || json.address?.region,
          json.address?.county || json.address?.state_district,
          json.address?.municipality || json.address?.town || json.address?.village,
        ]
          .filter(Boolean)
          .map((val: string, idx: number) => ({
            level: idx + 1,
            localType: idx === 0 ? 'Region' : idx === 1 ? 'Subdivision' : 'Locality',
            localOfficialName: val,
            englishName: val,
            isAuthoritative: false,
          })),
        localityLabel: json.address?.village || json.address?.town || null,
        confidence: 0.7,
        isSuggestion: true,
        isAuthoritative: false,
        provider: this.name,
      };
    }

    const list = await this.forwardGeocode(`${latitude},${longitude}`, opts);
    return list[0] || null;
  }
}

export class GeocodingService {
  private readonly fallbackProvider = new LocalAuthoritativeGeocodingProvider();
  private customProvider: IGeocodingProvider | null = null;

  constructor(overrideProvider?: IGeocodingProvider) {
    if (overrideProvider) {
      this.customProvider = overrideProvider;
    } else {
      this.customProvider = this.resolveConfiguredProvider();
    }
  }

  private resolveConfiguredProvider(): IGeocodingProvider | null {
    const mode = (process.env.GEOCODING_PROVIDER || 'local-authoritative').trim().toLowerCase();
    if (mode === 'mapbox' && process.env.MAPBOX_ACCESS_TOKEN) {
      return new ConfigurableHttpGeocodingProvider(
        'mapbox',
        'https://api.mapbox.com',
        process.env.MAPBOX_ACCESS_TOKEN,
        150
      );
    }
    if (mode === 'google' && process.env.GOOGLE_MAPS_API_KEY) {
      return new ConfigurableHttpGeocodingProvider(
        'google',
        'https://maps.googleapis.com',
        process.env.GOOGLE_MAPS_API_KEY,
        150
      );
    }
    if (mode === 'opencage' && process.env.OPENCAGE_API_KEY) {
      return new ConfigurableHttpGeocodingProvider(
        'opencage',
        'https://api.opencagedata.com',
        process.env.OPENCAGE_API_KEY,
        1000
      );
    }
    if (mode === 'self-hosted-nominatim' && process.env.NOMINATIM_BASE_URL) {
      return new ConfigurableHttpGeocodingProvider(
        'self-hosted-nominatim',
        process.env.NOMINATIM_BASE_URL,
        '',
        1100
      );
    }
    return null;
  }

  public getActiveProvider(): IGeocodingProvider {
    return this.customProvider || this.fallbackProvider;
  }

  public async forwardGeocode(params: {
    query: string;
    countryCode?: string;
    language?: string;
    limit?: number;
    userId?: string;
  }): Promise<ForwardGeocodeResponse> {
    const active = this.getActiveProvider();
    let results: GeocodingCandidate[] = [];
    let providerFallback = false;
    let networkWarning: string | undefined;
    let usedProvider = active;

    try {
      results = await active.forwardGeocode(params.query, {
        countryCode: params.countryCode,
        language: params.language,
        limit: params.limit,
      });
    } catch (err: any) {
      providerFallback = true;
      networkWarning = `Primary geocoding provider unavailable (${err?.message || 'network failure'}); using local authoritative index.`;
      usedProvider = this.fallbackProvider;
      results = await this.fallbackProvider.forwardGeocode(params.query, {
        countryCode: params.countryCode,
        language: params.language,
        limit: params.limit,
      });
    }

    const top = results[0];
    await this.recordAudit({
      userId: params.userId,
      queryType: 'forward',
      provider: usedProvider.name,
      queryText: params.query,
      resolvedLat: top?.latitude,
      resolvedLng: top?.longitude,
      countryCode: top?.countryCode || params.countryCode || null,
      suggestedAdminHierarchy: top?.adminHierarchy || [],
      formattedSuggestion: top?.formattedPlace || null,
      attribution: usedProvider.attribution,
      license: usedProvider.license,
    });

    return {
      query: params.query,
      provider: usedProvider.name,
      providerFallback,
      networkWarning,
      attribution: usedProvider.attribution,
      license: usedProvider.license,
      results,
    };
  }

  public async reverseGeocode(params: {
    latitude: number;
    longitude: number;
    language?: string;
    userId?: string;
  }): Promise<ReverseGeocodeResponse> {
    const active = this.getActiveProvider();
    let suggestion: GeocodingCandidate | null = null;
    let providerFallback = false;
    let networkWarning: string | undefined;
    let usedProvider = active;

    try {
      suggestion = await active.reverseGeocode(params.latitude, params.longitude, {
        language: params.language,
      });
    } catch (err: any) {
      providerFallback = true;
      networkWarning = `Primary reverse-geocoding provider failed (${err?.message || 'network failure'}); using local spatial fallback.`;
      usedProvider = this.fallbackProvider;
      suggestion = await this.fallbackProvider.reverseGeocode(params.latitude, params.longitude);
    }

    await this.recordAudit({
      userId: params.userId,
      queryType: 'reverse',
      provider: usedProvider.name,
      inputLat: params.latitude,
      inputLng: params.longitude,
      resolvedLat: params.latitude,
      resolvedLng: params.longitude,
      countryCode: suggestion?.countryCode || null,
      suggestedAdminHierarchy: suggestion?.adminHierarchy || [],
      formattedSuggestion: suggestion?.formattedPlace || null,
      attribution: usedProvider.attribution,
      license: usedProvider.license,
    });

    return {
      latitude: params.latitude,
      longitude: params.longitude,
      provider: usedProvider.name,
      providerFallback,
      networkWarning,
      isSuggestion: true,
      isAuthoritative: false,
      disclaimer: 'Non-authoritative suggestion; please verify or edit.',
      attribution: usedProvider.attribution,
      license: usedProvider.license,
      suggestion,
    };
  }

  public async recordManualCorrection(params: {
    userId?: string;
    latitude?: number;
    longitude?: number;
    countryCode: string;
    originalSuggestion?: AdminHierarchyNode[];
    correctedHierarchy: AdminHierarchyNode[];
    formattedLabel?: string;
  }) {
    const recordUuid = `geo_corr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const [saved] = await db
      .insert(geocodingRecords)
      .values({
        recordUuid,
        userId: params.userId || null,
        queryType: 'manual_correction',
        provider: 'manual',
        inputLat: params.latitude !== undefined ? String(params.latitude) : null,
        inputLng: params.longitude !== undefined ? String(params.longitude) : null,
        resolvedLat: params.latitude !== undefined ? String(params.latitude) : null,
        resolvedLng: params.longitude !== undefined ? String(params.longitude) : null,
        countryCode: params.countryCode.toUpperCase(),
        suggestedAdminHierarchy: params.originalSuggestion || [],
        formattedSuggestion: params.formattedLabel || null,
        isSuggestion: false,
        isAuthoritative: false,
        manuallyCorrected: true,
        correctedHierarchy: params.correctedHierarchy,
        attribution: 'Farmer Manual Geographical Correction',
        license: 'User-Provided',
      })
      .returning();

    return saved;
  }

  private async recordAudit(entry: {
    userId?: string;
    queryType: 'forward' | 'reverse' | 'search';
    provider: GeocodingProviderName;
    queryText?: string;
    inputLat?: number;
    inputLng?: number;
    resolvedLat?: number;
    resolvedLng?: number;
    countryCode?: string | null;
    suggestedAdminHierarchy?: AdminHierarchyNode[];
    formattedSuggestion?: string | null;
    attribution?: string;
    license?: string;
  }) {
    try {
      await db.insert(geocodingRecords).values({
        recordUuid: `geo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        userId: entry.userId || null,
        queryType: entry.queryType,
        provider: entry.provider,
        queryText: entry.queryText || null,
        inputLat: entry.inputLat !== undefined ? String(entry.inputLat) : null,
        inputLng: entry.inputLng !== undefined ? String(entry.inputLng) : null,
        resolvedLat: entry.resolvedLat !== undefined ? String(entry.resolvedLat) : null,
        resolvedLng: entry.resolvedLng !== undefined ? String(entry.resolvedLng) : null,
        countryCode: entry.countryCode || null,
        suggestedAdminHierarchy: entry.suggestedAdminHierarchy || [],
        formattedSuggestion: entry.formattedSuggestion || null,
        isSuggestion: true,
        isAuthoritative: false,
        manuallyCorrected: false,
        attribution: entry.attribution || null,
        license: entry.license || null,
      });
    } catch (err) {
      console.warn('[GeocodingService] Audit insert skipped:', err);
    }
  }
}

export const geocodingService = new GeocodingService();
