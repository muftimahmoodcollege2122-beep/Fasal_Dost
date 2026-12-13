// ─────────────────────────────────────────────────────────────────────────────
// tests/unit/global-geography.test.ts
// Comprehensive unit & integration tests for universal global geography,
// onboarding context suggestion, variable-depth hierarchies, EXIF extraction,
// provider-independent geocoding, farmer/farm separation, and image locations.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GeographyService } from '../../server/modules/geography/geography.service';
import {
  AUTHORITATIVE_DATASET_REGISTRY,
  GLOBAL_COUNTRIES_SEED,
  GLOBAL_ADMIN_AREAS_SEED,
} from '../../server/modules/geography/datasets.registry';
import {
  GeocodingService,
  ConfigurableHttpGeocodingProvider,
} from '../../server/modules/geocoding/geocoding.service';
import type { IGeocodingProvider } from '../../server/modules/geocoding/geocoding.types';
import { FarmerService } from '../../server/modules/farmers/farmer.service';
import { DiagnosticsService } from '../../server/modules/diagnostics/diagnostics.service';
import { aiOrchestrator } from '../../server/ai/ai.orchestrator';
import {
  normalizeBackendLang,
  validateClinicalDiagnosisOutput,
  mergeTranslatedDiagnosis,
} from '../../server/ai/pipeline/diagnostic-pipeline';
import { extractExifFromBytes } from '../../shared/exif';
import { SUPPORTED_LANGUAGES, t, getLocalizedCrops, normalizeLanguage } from '../../src/utils/i18n';

// Helper to synthesize a minimal valid JPEG with EXIF APP1 block (big-endian TIFF)
function buildTestJpegWithExif(opts: {
  dateTimeOriginal: string;
  offsetTimeOriginal: string;
  latDeg: number;
  latMin: number;
  latSec: number;
  latRef: 'N' | 'S';
  lngDeg: number;
  lngMin: number;
  lngSec: number;
  lngRef: 'E' | 'W';
  hPosErrorMeters: number;
}): Uint8Array {
  const chunks: number[] = [];
  const pushU16 = (v: number) => {
    chunks.push((v >> 8) & 0xff, v & 0xff);
  };
  const pushAscii = (s: string) => {
    for (let i = 0; i < s.length; i++) chunks.push(s.charCodeAt(i));
    chunks.push(0);
  };

  // Build TIFF payload first in a temporary array
  const tiff: number[] = [];
  const tU16 = (v: number) => tiff.push((v >> 8) & 0xff, v & 0xff);
  const tU32 = (v: number) =>
    tiff.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  const setU32At = (idx: number, v: number) => {
    tiff[idx] = (v >>> 24) & 0xff;
    tiff[idx + 1] = (v >>> 16) & 0xff;
    tiff[idx + 2] = (v >>> 8) & 0xff;
    tiff[idx + 3] = v & 0xff;
  };
  const tAscii = (s: string) => {
    for (let i = 0; i < s.length; i++) tiff.push(s.charCodeAt(i));
    tiff.push(0);
  };

  // TIFF Header: "MM" (0x4d4d), 0x002a, IFD0 offset = 8
  tU16(0x4d4d);
  tU16(0x002a);
  tU32(8);

  // IFD0: 2 entries -> 0x8769 (ExifIFDPointer), 0x8825 (GPSInfoIFDPointer)
  tU16(2);
  // Entry 1: ExifIFD
  tU16(0x8769);
  tU16(4); // LONG
  tU32(1);
  const exifPtrPos = tiff.length;
  tU32(0); // placeholder
  // Entry 2: GPSIFD
  tU16(0x8825);
  tU16(4); // LONG
  tU32(1);
  const gpsPtrPos = tiff.length;
  tU32(0); // placeholder
  tU32(0); // next IFD = 0

  // Exif IFD
  const exifIfdOffset = tiff.length;
  setU32At(exifPtrPos, exifIfdOffset);
  tU16(2); // 2 entries: 0x9003 DateTimeOriginal, 0x9011 OffsetTimeOriginal
  // DateTimeOriginal (ASCII)
  tU16(0x9003);
  tU16(2);
  tU32(opts.dateTimeOriginal.length + 1);
  const dtOffsetPos = tiff.length;
  tU32(0);
  // OffsetTimeOriginal (ASCII)
  tU16(0x9011);
  tU16(2);
  tU32(opts.offsetTimeOriginal.length + 1);
  const tzOffsetPos = tiff.length;
  tU32(0);
  tU32(0); // next IFD

  setU32At(dtOffsetPos, tiff.length);
  tAscii(opts.dateTimeOriginal);
  setU32At(tzOffsetPos, tiff.length);
  tAscii(opts.offsetTimeOriginal);

  // GPS IFD (5 entries)
  const gpsIfdOffset = tiff.length;
  setU32At(gpsPtrPos, gpsIfdOffset);
  tU16(5);

  // 0x0001 GPSLatitudeRef (ASCII count 2 inline)
  tU16(0x0001);
  tU16(2);
  tU32(2);
  tiff.push(opts.latRef.charCodeAt(0), 0, 0, 0);

  // 0x0002 GPSLatitude (3 RATIONALs)
  tU16(0x0002);
  tU16(5);
  tU32(3);
  const latValOffsetPos = tiff.length;
  tU32(0);

  // 0x0003 GPSLongitudeRef (ASCII count 2 inline)
  tU16(0x0003);
  tU16(2);
  tU32(2);
  tiff.push(opts.lngRef.charCodeAt(0), 0, 0, 0);

  // 0x0004 GPSLongitude (3 RATIONALs)
  tU16(0x0004);
  tU16(5);
  tU32(3);
  const lngValOffsetPos = tiff.length;
  tU32(0);

  // 0x001F GPSHPositioningError (1 RATIONAL)
  tU16(0x001f);
  tU16(5);
  tU32(1);
  const errValOffsetPos = tiff.length;
  tU32(0);

  tU32(0); // next IFD

  // Write GPS RATIONAL values
  setU32At(latValOffsetPos, tiff.length);
  tU32(opts.latDeg); tU32(1);
  tU32(opts.latMin); tU32(1);
  tU32(opts.latSec); tU32(1);

  setU32At(lngValOffsetPos, tiff.length);
  tU32(opts.lngDeg); tU32(1);
  tU32(opts.lngMin); tU32(1);
  tU32(opts.lngSec); tU32(1);

  setU32At(errValOffsetPos, tiff.length);
  tU32(opts.hPosErrorMeters); tU32(1);

  // Assemble JPEG: SOI + APP1 ("Exif\0\0" + TIFF) + EOI
  pushU16(0xffd8);
  pushU16(0xffe1);
  const app1Length = 2 + 6 + tiff.length;
  pushU16(app1Length);
  pushAscii('Exif\0'); // pushes "Exif\0" + 0 => 6 bytes total
  for (const b of tiff) chunks.push(b);
  pushU16(0xffd9);

  return new Uint8Array(chunks);
}

describe('Global Geography, Onboarding, Geocoding & Farm Separation', () => {
  const geographyService = new GeographyService();
  const geocodingService = new GeocodingService();
  const farmerService = new FarmerService();
  const diagnosticsService = new DiagnosticsService();

  beforeEach(async () => {
    await geographyService.ensureSeeded();
  });

  it('supports all 10 required countries with valid ISO 3166-1 metadata and variable depth schemas', async () => {
    const required = ['PK', 'IN', 'US', 'GB', 'CN', 'BR', 'ID', 'NG', 'FR', 'AU'];
    const countries = await geographyService.listCountries();
    const alpha2Set = new Set(countries.map((c) => c.alpha2));

    for (const code of required) {
      expect(alpha2Set.has(code)).toBe(true);
      const detail = await geographyService.getCountryByCode(code);
      expect(detail).not.toBeNull();
      expect(detail!.alpha3).toHaveLength(3);
      expect(detail!.numericCode).toHaveLength(3);
      expect(Array.isArray(detail!.adminHierarchySchema)).toBe(true);
      expect(detail!.adminHierarchySchema!.length).toBeGreaterThan(0);

      const topAreas = await geographyService.getAdministrativeAreas({
        countryCode: code,
        parentId: null,
      });
      expect(topAreas.length).toBeGreaterThan(0);
    }

    const iso1 = AUTHORITATIVE_DATASET_REGISTRY.find((d) => d.datasetCode === 'ISO_3166_1');
    const gaul = AUTHORITATIVE_DATASET_REGISTRY.find((d) => d.datasetCode === 'FAO_GAUL_2024');
    expect(iso1?.commercialUsePermitted).toBe(true);
    expect(gaul?.version).toContain('2024');
    expect(gaul?.knownLimitations.join(' ').toLowerCase()).toContain('not');
    expect(GLOBAL_COUNTRIES_SEED.length).toBeGreaterThanOrEqual(20);
  });

  it('handles variable administrative hierarchy depths (0/1 levels, 2 levels, 3+ levels, and incomplete rural mapping)', async () => {
    // City-state with 0 administrative subdivisions (Monaco)
    const mc = await geographyService.getCountryByCode('MC');
    expect(mc).not.toBeNull();
    expect(mc!.adminHierarchySchema!.length).toBe(0);
    const mcAreas = await geographyService.getAdministrativeAreas({
      countryCode: 'MC',
      parentId: null,
    });
    expect(mcAreas.length).toBe(0);

    // 1-level city-state (Singapore)
    const sgAreas = await geographyService.getAdministrativeAreas({
      countryCode: 'SG',
      parentId: null,
    });
    expect(sgAreas.length).toBeGreaterThan(0);
    const sgChildren = await geographyService.getAdministrativeAreas({
      countryCode: 'SG',
      parentId: sgAreas[0].id,
    });
    expect(sgChildren.length).toBe(0);

    // 2+ levels (Brazil: São Paulo -> Ribeirão Preto)
    const brStates = await geographyService.getAdministrativeAreas({
      countryCode: 'BR',
      parentId: null,
    });
    const sp = brStates.find((a) => a.iso3166_2Code === 'BR-SP');
    expect(sp).toBeDefined();
    const brMunis = await geographyService.getAdministrativeAreas({
      countryCode: 'BR',
      parentId: sp!.id,
    });
    expect(brMunis.some((m) => m.localOfficialName === 'Ribeirão Preto')).toBe(true);

    // 3 levels (China: Sichuan -> Chengdu -> Pidu District) with non-Latin endonyms
    const cnTop = await geographyService.getAdministrativeAreas({
      countryCode: 'CN',
      parentId: null,
      language: 'zh',
    });
    const sichuan = cnTop.find((a) => a.iso3166_2Code === 'CN-SC');
    expect(sichuan).toBeDefined();
    expect(sichuan!.displayName).toBe('四川省');
    const cnPrefectures = await geographyService.getAdministrativeAreas({
      countryCode: 'CN',
      parentId: sichuan!.id,
      language: 'zh',
    });
    const chengdu = cnPrefectures.find((a) => a.englishName === 'Chengdu');
    expect(chengdu).toBeDefined();
    expect(chengdu!.displayName).toBe('成都市');
    const cnCounties = await geographyService.getAdministrativeAreas({
      countryCode: 'CN',
      parentId: chengdu!.id,
      language: 'zh',
    });
    expect(cnCounties.length).toBeGreaterThan(0);

    // Incomplete rural mapping (Chad: level 1 exists, deeper levels empty — never crashes)
    const tdTop = await geographyService.getAdministrativeAreas({
      countryCode: 'TD',
      parentId: null,
    });
    expect(tdTop.length).toBeGreaterThan(0);
    const tdSub = await geographyService.getAdministrativeAreas({
      countryCode: 'TD',
      parentId: tdTop[0].id,
    });
    expect(tdSub).toEqual([]);
  });

  it('deduplicates repeated dataset imports cleanly', async () => {
    const areaCountBefore = (
      await geographyService.getAdministrativeAreas({ countryCode: 'US' })
    ).length;

    const repeat = await geographyService.upsertAdminAreasBatch(GLOBAL_ADMIN_AREAS_SEED);
    expect(repeat.deduplicated).toBe(GLOBAL_ADMIN_AREAS_SEED.length);
    const areaCountAfter = (
      await geographyService.getAdministrativeAreas({ countryCode: 'US' })
    ).length;
    expect(areaCountAfter).toBe(areaCountBefore);
  });

  it('never assumes country solely from application language and suggests country from device context', async () => {
    // Bare 'en' language or locale must NOT force US or GB
    const bareEn = await geographyService.suggestCountryFromContext({ localeTag: 'en' });
    expect(bareEn.suggestedCountryCode).toBeNull();

    // Bare 'es' must NOT force ES
    const bareEs = await geographyService.suggestCountryFromContext({ localeTag: 'es' });
    expect(bareEs.suggestedCountryCode).toBeNull();

    // Explicit timezone DOES suggest a country regardless of app language
    const fromTz = await geographyService.suggestCountryFromContext({
      localeTag: 'en',
      timezone: 'America/Sao_Paulo',
    });
    expect(fromTz.suggestedCountryCode).toBe('BR');

    // Explicit region tag in locale DOES suggest a country
    const fromRegionLocale = await geographyService.suggestCountryFromContext({
      localeTag: 'pt-BR',
    });
    expect(fromRegionLocale.suggestedCountryCode).toBe('BR');
  });

  it('enforces geocoding rules: flags reverse-geocoding as non-authoritative suggestions, logs manual corrections, blocks public Nominatim, and handles network failures', async () => {
    // Public nominatim.openstreetmap.org must be explicitly blocked
    expect(
      () =>
        new ConfigurableHttpGeocodingProvider(
          'self-hosted-nominatim',
          'https://nominatim.openstreetmap.org',
          '',
          1100
        )
    ).toThrow(/prohibited/i);

    // Reverse geocoding returns non-authoritative suggestion
    const rev = await geocodingService.reverseGeocode({
      latitude: -21.1704,
      longitude: -47.8103,
      language: 'pt',
    });
    expect(rev.isSuggestion).toBe(true);
    expect(rev.isAuthoritative).toBe(false);
    expect(rev.suggestion?.countryCode).toBe('BR');
    expect(rev.disclaimer.toLowerCase()).toContain('non-authoritative');

    // Manual correction persists audit record
    const correction = await geocodingService.recordManualCorrection({
      userId: 'test_farmer_geo',
      latitude: -21.1704,
      longitude: -47.8103,
      countryCode: 'BR',
      originalSuggestion: rev.suggestion?.adminHierarchy || [],
      correctedHierarchy: [
        {
          level: 1,
          localType: 'Estado',
          localOfficialName: 'São Paulo',
          englishName: 'Sao Paulo',
          isAuthoritative: false,
        },
        {
          level: 2,
          localType: 'Município',
          localOfficialName: 'Sertãozinho',
          englishName: 'Sertaozinho',
          isAuthoritative: false,
        },
      ],
      formattedLabel: 'Sertãozinho, São Paulo, BR',
    });
    expect(correction.manuallyCorrected).toBe(true);
    expect(correction.id).toBeGreaterThan(0);

    // Network failure graceful fallback to LocalAuthoritativeGeocodingProvider
    const failingProvider: IGeocodingProvider = {
      name: 'self-hosted-nominatim',
      attribution: 'Test Provider',
      license: 'Test',
      forwardGeocode: async () => {
        throw new Error('ECONNREFUSED network timeout');
      },
      reverseGeocode: async () => {
        throw new Error('ECONNREFUSED network timeout');
      },
    };
    const resilientService = new GeocodingService(failingProvider);
    const fallbackFwd = await resilientService.forwardGeocode({
      query: 'Sichuan',
      language: 'zh',
    });
    expect(fallbackFwd.providerFallback).toBe(true);
    expect(fallbackFwd.results.length).toBeGreaterThan(0);
    expect(fallbackFwd.results[0].countryCode).toBe('CN');
  });

  it('extracts EXIF GPS, capture timestamp, and timezone offset without inventing missing data', () => {
    const jpegWithExif = buildTestJpegWithExif({
      dateTimeOriginal: '2026:07:14 08:30:00',
      offsetTimeOriginal: '-03:00',
      latDeg: 21,
      latMin: 10,
      latSec: 12,
      latRef: 'S',
      lngDeg: 47,
      lngMin: 48,
      lngSec: 36,
      lngRef: 'W',
      hPosErrorMeters: 8,
    });

    const parsed = extractExifFromBytes(jpegWithExif);
    expect(parsed.exifPresent).toBe(true);
    expect(parsed.hasGps).toBe(true);
    expect(parsed.latitude).toBeCloseTo(-21.17, 3);
    expect(parsed.longitude).toBeCloseTo(-47.81, 3);
    expect(parsed.accuracyMeters).toBe(8);
    expect(parsed.imageCapturedAt).toBe('2026-07-14T08:30:00-03:00');
    expect(parsed.originalTimezoneOffset).toBe('-03:00');

    // Missing EXIF returns null coordinates & timestamps (never invented)
    const emptyBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const missing = extractExifFromBytes(emptyBytes);
    expect(missing.exifPresent).toBe(false);
    expect(missing.hasGps).toBe(false);
    expect(missing.latitude).toBeNull();
    expect(missing.longitude).toBeNull();
    expect(missing.imageCapturedAt).toBeNull();
  });

  it('separates farmer residence from multiple farms and associates scans with farms, EXIF, denied GPS, or unavailable location without blocking', async () => {
    const uid = `global_farmer_br_${Date.now()}`;

    const aiSpy = vi.spyOn(aiOrchestrator, 'diagnoseCropLeaf').mockResolvedValue({
      pipelineVersion: 'test-v1',
      trace: [],
      diagnosis: {
        is_valid_plant: true,
        is_image_clear: true,
        rejection_code: 'NONE',
        image_quality: 'good',
        crop_detected_en: 'Soybean',
        crop_detected_localized: 'Soja',
        overall_confidence: 92,
        is_healthy: true,
        diseases: [],
        prevention_en: 'Continue routine scouting.',
        prevention_localized: 'Continue o monitoramento de rotina.',
      } as any,
    });

    try {
      // 1. Save farmer residential profile (separate from farms)
      const profile = await farmerService.upsertProfile(uid, {
        fullName: 'Maria Silva',
        phoneNumber: '+55 16 99999 0000',
        countryCode: 'BR',
        residenceLabel: 'Centro, Ribeirão Preto',
        locationSkipped: false,
        preferredLanguage: 'pt',
        ttsEnabled: true,
        notificationsEnabled: true,
      });
      expect(profile.countryCode).toBe('BR');
      expect(profile.preferredLanguage).toBe('pt');
      expect(profile.residenceLabel).toBe('Centro, Ribeirão Preto');

      // 2. Register 2 distinct farms with different locations, crops, and GeoJSON boundaries
      const farm1 = await farmerService.createFarm(uid, {
        name: 'Fazenda Esperança Norte',
        sizeValue: '45',
        sizeUnit: 'hectares',
        crops: ['Soybean', 'Maize'],
        location: {
          countryCode: 'BR',
          localityLabel: 'Ribeirão Preto Rural',
          latitude: -21.1704,
          longitude: -47.8103,
          locationSource: 'manual_selection',
          boundaryGeoJson: {
            type: 'Polygon',
            coordinates: [[[-47.82, -21.18], [-47.80, -21.18], [-47.80, -21.16], [-47.82, -21.18]]],
          },
          confirmedByUser: true,
        },
      });
      const farm2 = await farmerService.createFarm(uid, {
        name: 'Sítio Café Sul',
        sizeValue: '18',
        sizeUnit: 'hectares',
        crops: ['Coffee'],
        location: {
          countryCode: 'BR',
          localityLabel: 'Franca Highlands',
          latitude: -20.5386,
          longitude: -47.4008,
          locationSource: 'device_gps',
          confirmedByUser: true,
        },
      });

      const farms = await farmerService.listFarms(uid);
      expect(farms.length).toBe(2);
      expect(farms.map((f) => f.name)).toContain('Fazenda Esperança Norte');
      expect(farms.flatMap((f) => f.crops)).toContain('Coffee');

      // 3. Scan with NO location at all -> must NOT block diagnosis; records 'unavailable'
      const scanNoLoc = await diagnosticsService.analyzeAndRecordCrop({
        userId: uid,
        imageBase64: 'dGVzdA==',
        cropName: 'Soybean',
        language: 'pt',
      });
      expect(scanNoLoc.scanCode).toBeDefined();
      expect(scanNoLoc.location?.locationSource).toBe('unavailable');
      expect(scanNoLoc.location?.latitude).toBeNull();
      expect(scanNoLoc.location?.serverUploadedAt).toBeDefined();

      // 4. Scan with device_gps when userConsented = false -> coordinates must NOT be persisted
      const scanDenied = await diagnosticsService.analyzeAndRecordCrop({
        userId: uid,
        imageBase64: 'dGVzdA==',
        cropName: 'Soybean',
        language: 'pt',
        location: {
          latitude: -21.1704,
          longitude: -47.8103,
          locationSource: 'device_gps',
          userConsented: false,
        },
      });
      expect(scanDenied.location?.locationSource).toBe('unavailable');
      expect(scanDenied.location?.latitude).toBeNull();

      // 5. Scan associated with registered farm1 -> inherits farm location & farmName
      const scanWithFarm = await diagnosticsService.analyzeAndRecordCrop({
        userId: uid,
        imageBase64: 'dGVzdA==',
        cropName: 'Soybean',
        language: 'pt',
        farmId: farm1.id,
        location: {
          locationSource: 'registered_farm',
          userConsented: true,
        },
      });
      expect(scanWithFarm.farmId).toBe(farm1.id);
      expect(scanWithFarm.location?.locationSource).toBe('registered_farm');
      expect(scanWithFarm.location?.farmName).toBe('Fazenda Esperança Norte');
      expect(scanWithFarm.location?.latitude).toBeCloseTo(-21.1704, 3);

      // 6. Scan with EXIF GPS and distinct capture timestamp vs upload timestamp
      const captureIso = '2026-07-14T08:30:00-03:00';
      const scanExif = await diagnosticsService.analyzeAndRecordCrop({
        userId: uid,
        imageBase64: 'dGVzdA==',
        cropName: 'Coffee',
        language: 'pt',
        farmId: farm2.id,
        location: {
          latitude: -20.5386,
          longitude: -47.4008,
          accuracyMeters: 6,
          imageCapturedAt: captureIso,
          originalTimezoneOffset: '-03:00',
          locationSource: 'image_exif_gps',
          userConsented: true,
        },
      });
      expect(scanExif.location?.locationSource).toBe('image_exif_gps');
      expect(scanExif.location?.accuracyMeters).toBe(6);
      expect(scanExif.location?.originalTimezoneOffset).toBe('-03:00');
      expect(scanExif.location?.imageCapturedAt).not.toBe(scanExif.location?.serverUploadedAt);
      expect(scanExif.location?.countryCode).toBe('BR');

      // Verify persisted retrieval via getScanByCode preserves location & farm association
      const reloaded = await diagnosticsService.getScanByCode(scanExif.scanCode!);
      expect(reloaded?.location?.locationSource).toBe('image_exif_gps');
      expect(reloaded?.location?.farmName).toBe('Sítio Café Sul');
    } finally {
      aiSpy.mockRestore();
    }
  });

  it('supports all 12 global languages across core UI, onboarding keys, crops, and AI pipeline', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toEqual([
      'en',
      'zh-CN',
      'hi-IN',
      'es',
      'pt-BR',
      'ar',
      'fr',
      'bn',
      'id',
      'ur',
      'ru',
      'de',
    ]);

    expect(normalizeLanguage('zh')).toBe('zh-CN');
    expect(normalizeLanguage('hi')).toBe('hi-IN');
    expect(normalizeLanguage('pt')).toBe('pt-BR');
    expect(normalizeBackendLang('zh')).toBe('zh-CN');
    expect(normalizeBackendLang('de')).toBe('de');

    for (const lang of codes) {
      expect(t('stepLangTitle', lang)).not.toBe('stepLangTitle');
      expect(t('stepCountryTitle', lang)).not.toBe('stepCountryTitle');
      expect(t('skipLocationBtn', lang)).not.toBe('skipLocationBtn');
      expect(t('farmsManagerTitle', lang)).not.toBe('farmsManagerTitle');
      expect(t('voiceTtsPref', lang)).not.toBe('voiceTtsPref');
      expect(t('notificationsPref', lang)).not.toBe('notificationsPref');
      expect(t('analyzeBtn', lang)).not.toBe('analyzeBtn');
      expect(t('accountSettingsTitle', lang)).not.toBe('accountSettingsTitle');
      const crops = getLocalizedCrops(lang);
      expect(crops.length).toBeGreaterThanOrEqual(20);
      expect(crops[0].name.length).toBeGreaterThan(0);
    }

    // Ensure non-Urdu languages never inherit Urdu fields when _localized is omitted
    const rawWithoutLocalized = JSON.stringify({
      crop_detected_en: 'Wheat',
      crop_detected_ur: 'گندم',
      is_healthy: false,
      overall_confidence: 90,
      rejection_code: 'NONE',
      diseases: [
        {
          disease_name_en: 'Leaf Rust',
          disease_name_ur: 'پتے کا زنگ',
          severity: 'high',
          confidence: 90,
          description_en: 'Orange pustules on leaves.',
          symptoms_en: ['Orange pustules'],
          treatment_en: ['Apply triazole fungicide'],
          urgency_en: 'Treat within 48 hours',
        },
      ],
      prevention_en: 'Use resistant cultivars.',
    });
    const frResult = validateClinicalDiagnosisOutput(rawWithoutLocalized, 'Wheat', 'fr');
    expect(frResult?.language).toBe('fr');
    expect(frResult?.diseases[0].disease_name_localized).toBe('Leaf Rust');

    const mergedFr = mergeTranslatedDiagnosis(
      frResult!,
      JSON.stringify({
        crop_detected_localized: 'Blé',
        prevention_localized: 'Utiliser des variétés résistantes.',
        diseases: [
          {
            disease_name_localized: 'Rouille des feuilles',
            description_localized: 'Pustules orange sur les feuilles.',
            symptoms_localized: ['Pustules orange'],
            treatment_localized: ['Appliquer un fongicide triazole'],
            urgency_localized: 'Traiter sous 48 heures',
          },
        ],
      }),
      'fr'
    );
    expect(mergedFr.language).toBe('fr');
    expect(mergedFr.crop_detected_localized).toBe('Blé');
    expect(mergedFr.diseases[0].disease_name_localized).toBe('Rouille des feuilles');
  });

  it('includes idempotent PostgreSQL + backward-compatible Pakistan migration SQL', () => {
    const sqlPath = path.resolve(process.cwd(), 'drizzle/0003_global_geography_and_farms.sql');
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "countries"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "administrative_areas"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "farms"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "farm_locations"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "image_locations"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "geocoding_records"');
    expect(sql).toContain('INSERT INTO "countries"');
    expect(sql).toContain('FARM-LEGACY-');
  });
});
