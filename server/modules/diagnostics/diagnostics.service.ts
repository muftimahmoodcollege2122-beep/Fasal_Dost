// ─────────────────────────────────────────────────────────────────────────────
// server/modules/diagnostics/diagnostics.service.ts
// Crop Disease Diagnostic Domain Service
// Delegates AI inference to Orchestrator & persists Scan + ImageLocation + Farm
// ─────────────────────────────────────────────────────────────────────────────

import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  diagnosticDiseases,
  diagnosticScans,
  farmLocations,
  farms,
  imageLocations,
  users,
} from '../../../src/db/schema.ts';
import { extractExifFromBase64 } from '../../../shared/exif';
import { AppError } from '../../core/types';
import { redisCache } from '../../core/redis';
import { aiOrchestrator } from '../../ai/ai.orchestrator';
import { normalizeBackendLang } from '../../ai/pipeline/diagnostic-pipeline';
import { geocodingService } from '../geocoding/geocoding.service';
import { subscriptionsService } from '../subscriptions/subscriptions.service';
import {
  DiagnosticResultDto,
  IDiagnosticsModule,
  ImageLocationRecordDto,
  ScanCropRequestDto,
  ScanLocationSource,
} from './diagnostics.interface';

const SUPPORTED_CROPS = [
  'Wheat', 'Cotton', 'Rice', 'Sugarcane', 'Maize', 'Mango',
  'Tomato', 'Potato', 'Onion', 'Chili', 'Mustard', 'Sunflower',
  'Chickpea', 'Lentil', 'Banana', 'Citrus', 'Guava', 'Okra',
  'Soybean', 'Coffee', 'Cassava', 'Olive', 'Grape',
];

function parseDateSafe(raw?: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export class DiagnosticsService implements IDiagnosticsModule {
  /**
   * Resolves the image location without ever fabricating precise GPS coordinates.
   * Respects user consent, preserves original capture timestamp separately from
   * server upload time, and distinguishes all 5 location sources.
   */
  public async resolveImageLocationForScan(
    dto: ScanCropRequestDto,
    serverUploadedAt: Date
  ): Promise<{
    farmId: number | null;
    farmName: string | null;
    locationRecord: ImageLocationRecordDto;
    exifMetadataPreserved: Record<string, any> | null;
  }> {
    const serverExif = extractExifFromBase64(dto.imageBase64);
    const inputLoc = dto.location;
    const requestedFarmId = dto.farmId ?? inputLoc?.farmId ?? null;

    const capturedAtStr =
      inputLoc?.imageCapturedAt || serverExif.imageCapturedAt || null;
    const originalTimezoneOffset =
      inputLoc?.originalTimezoneOffset || serverExif.originalTimezoneOffset || null;
    const exifMetadataPreserved =
      inputLoc?.exifMetadataPreserved ||
      (serverExif.exifPresent
        ? {
            exifPresent: serverExif.exifPresent,
            hasGps: serverExif.hasGps,
            cameraMake: serverExif.cameraMake || null,
            cameraModel: serverExif.cameraModel || null,
            altitudeMeters: serverExif.altitudeMeters ?? null,
            imageCapturedAt: serverExif.imageCapturedAt,
            originalTimezoneOffset: serverExif.originalTimezoneOffset,
          }
        : null);

    let farmRow: typeof farms.$inferSelect | null = null;
    let farmLocRow: typeof farmLocations.$inferSelect | null = null;
    if (requestedFarmId) {
      const [f] = await db.select().from(farms).where(eq(farms.id, requestedFarmId)).limit(1);
      if (f && (!dto.userId || f.farmerId === dto.userId)) {
        farmRow = f;
        const [fl] = await db
          .select()
          .from(farmLocations)
          .where(and(eq(farmLocations.farmId, f.id), eq(farmLocations.isCurrent, true)))
          .limit(1);
        farmLocRow = fl || null;
      }
    }

    const consented = inputLoc?.userConsented !== false;
    let source: ScanLocationSource = 'unavailable';
    let latitude: number | null = null;
    let longitude: number | null = null;
    let accuracyMeters: number | null = null;
    let countryCode: string | null = inputLoc?.countryCode?.toUpperCase() || null;
    let adminAreas = Array.isArray(inputLoc?.adminAreas) ? inputLoc.adminAreas : [];
    let locationLabel = inputLoc?.locationLabel || null;

    if (
      inputLoc?.locationSource === 'device_gps' &&
      consented &&
      typeof inputLoc.latitude === 'number' &&
      typeof inputLoc.longitude === 'number' &&
      Number.isFinite(inputLoc.latitude) &&
      Number.isFinite(inputLoc.longitude)
    ) {
      source = 'device_gps';
      latitude = inputLoc.latitude;
      longitude = inputLoc.longitude;
      accuracyMeters =
        typeof inputLoc.accuracyMeters === 'number' ? inputLoc.accuracyMeters : null;
    } else if (
      (inputLoc?.locationSource === 'image_exif_gps' ||
        (!inputLoc?.locationSource && serverExif.hasGps)) &&
      consented
    ) {
      const lat =
        typeof inputLoc?.latitude === 'number' ? inputLoc.latitude : serverExif.latitude;
      const lng =
        typeof inputLoc?.longitude === 'number' ? inputLoc.longitude : serverExif.longitude;
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        source = 'image_exif_gps';
        latitude = lat;
        longitude = lng;
        accuracyMeters =
          typeof inputLoc?.accuracyMeters === 'number'
            ? inputLoc.accuracyMeters
            : serverExif.accuracyMeters;
      }
    } else if (inputLoc?.locationSource === 'manual_selection') {
      if (
        (typeof inputLoc.latitude === 'number' && typeof inputLoc.longitude === 'number') ||
        countryCode ||
        adminAreas.length > 0 ||
        locationLabel
      ) {
        source = 'manual_selection';
        latitude = typeof inputLoc.latitude === 'number' ? inputLoc.latitude : null;
        longitude = typeof inputLoc.longitude === 'number' ? inputLoc.longitude : null;
        accuracyMeters =
          typeof inputLoc.accuracyMeters === 'number' ? inputLoc.accuracyMeters : null;
      }
    } else if (farmLocRow) {
      source = 'registered_farm';
      latitude =
        farmLocRow.latitude !== null && farmLocRow.latitude !== undefined
          ? Number(farmLocRow.latitude)
          : null;
      longitude =
        farmLocRow.longitude !== null && farmLocRow.longitude !== undefined
          ? Number(farmLocRow.longitude)
          : null;
      accuracyMeters =
        farmLocRow.accuracyMeters !== null && farmLocRow.accuracyMeters !== undefined
          ? Number(farmLocRow.accuracyMeters)
          : null;
      countryCode = countryCode || farmLocRow.countryCode;
      if (adminAreas.length === 0) adminAreas = farmLocRow.adminHierarchy || [];
      locationLabel = locationLabel || farmLocRow.localityLabel || farmRow?.name || null;
    } else if (dto.province || dto.district) {
      // Legacy API field support only if explicitly provided by older clients
      source = 'manual_selection';
      adminAreas = [
        ...(dto.province
          ? [{ level: 1, localType: 'Subdivision', localOfficialName: dto.province, englishName: dto.province, isAuthoritative: false }]
          : []),
        ...(dto.district
          ? [{ level: 2, localType: 'Locality', localOfficialName: dto.district, englishName: dto.district, isAuthoritative: false }]
          : []),
      ];
      locationLabel = [dto.district, dto.province].filter(Boolean).join(', ');
    }

    // If GPS/EXIF coordinates exist without country/admin context, get non-authoritative suggestion
    if (
      latitude !== null &&
      longitude !== null &&
      (!countryCode || adminAreas.length === 0)
    ) {
      try {
        const rev = await geocodingService.reverseGeocode({
          latitude,
          longitude,
          userId: dto.userId,
        });
        if (rev.suggestion) {
          countryCode = countryCode || rev.suggestion.countryCode;
          if (adminAreas.length === 0) {
            adminAreas = rev.suggestion.adminHierarchy.map((n) => ({
              ...n,
              isAuthoritative: false,
            }));
          }
          locationLabel = locationLabel || rev.suggestion.formattedPlace;
        }
      } catch {
        // Ignore reverse-geocoding failure; never block or invent data
      }
    }

    return {
      farmId: farmRow?.id ?? null,
      farmName: farmRow?.name ?? null,
      exifMetadataPreserved,
      locationRecord: {
        farmId: farmRow?.id ?? null,
        farmName: farmRow?.name ?? null,
        latitude,
        longitude,
        accuracyMeters,
        countryCode,
        adminAreas,
        locationLabel,
        imageCapturedAt: capturedAtStr,
        serverUploadedAt: serverUploadedAt.toISOString(),
        originalTimezoneOffset,
        locationSource: source,
        userConsented: consented,
      },
    };
  }

  public async analyzeAndRecordCrop(dto: ScanCropRequestDto): Promise<DiagnosticResultDto> {
    const userLang = dto.language || 'en';
    const serverUploadedAt = new Date();

    // Enforce distributed subscription quota before running AI inference
    await subscriptionsService.checkAndConsumeScanQuota(dto.userId, dto.clientIp);

    // Diagnosis is NEVER blocked when location is unavailable
    const resolvedLocation = await this.resolveImageLocationForScan(dto, serverUploadedAt);

    const orchestrated = await aiOrchestrator.diagnoseCropLeaf({
      imageBase64: dto.imageBase64,
      cropName: dto.cropName,
      language: userLang,
      apiKey: dto.apiKey,
      openRouterApiKey: dto.openRouterApiKey,
      openRouterModel: dto.openRouterModel,
    });

    const result = orchestrated.diagnosis;
    const scanCode =
      result.scanCode ||
      `SCAN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    result.scanCode = scanCode;
    result.pipeline_version = orchestrated.pipelineVersion;
    result.pipeline_trace = orchestrated.trace;
    result.createdAt = result.createdAt || serverUploadedAt.toISOString();
    result.farmId = resolvedLocation.farmId;
    result.location = resolvedLocation.locationRecord;

    if (result.rejection_code === 'NONE') {
      try {
        if (dto.userId) {
          await db.insert(users).values({ uid: dto.userId, role: 'farmer' }).onConflictDoNothing();
        }

        const loc = resolvedLocation.locationRecord;
        const firstAdmin = loc.adminAreas?.[0];
        const secondAdmin = loc.adminAreas?.[1];

        const [scanRecord] = await db
          .insert(diagnosticScans)
          .values({
            scanCode,
            userId: dto.userId || null,
            farmId: resolvedLocation.farmId,
            clientIp: dto.clientIp || null,
            cropDetected: result.crop_detected_en,
            isHealthy: result.is_healthy,
            overallConfidence: result.overall_confidence,
            imageQuality: result.image_quality,
            preventionAdvice: result.prevention_en,
            countryCode: loc.countryCode,
            locationProvince: dto.province || firstAdmin?.englishName || firstAdmin?.localOfficialName || null,
            locationDistrict: dto.district || secondAdmin?.englishName || secondAdmin?.localOfficialName || null,
            locationSource: loc.locationSource,
            imageCapturedAt: parseDateSafe(loc.imageCapturedAt),
          })
          .returning();

        if (scanRecord) {
          await db.insert(imageLocations).values({
            scanId: scanRecord.id,
            farmId: resolvedLocation.farmId,
            latitude: loc.latitude !== null ? String(loc.latitude) : null,
            longitude: loc.longitude !== null ? String(loc.longitude) : null,
            accuracyMeters: loc.accuracyMeters !== null ? String(loc.accuracyMeters) : null,
            countryCode: loc.countryCode,
            adminAreas: loc.adminAreas,
            locationLabel: loc.locationLabel || null,
            imageCapturedAt: parseDateSafe(loc.imageCapturedAt),
            serverUploadedAt,
            originalTimezoneOffset: loc.originalTimezoneOffset,
            locationSource: loc.locationSource,
            exifMetadataPreserved: resolvedLocation.exifMetadataPreserved,
            userConsented: loc.userConsented,
          });

          if (result.diseases && result.diseases.length > 0) {
            for (const d of result.diseases) {
              await db.insert(diagnosticDiseases).values({
                scanId: scanRecord.id,
                diseaseName: d.disease_name_en,
                severity: d.severity,
                confidence: d.confidence,
                description: d.description_en,
                symptoms: d.symptoms_en,
                treatment: d.treatment_en,
                urgency: d.urgency_en,
              });
            }
          }
        }

        await redisCache.set(`scan:${scanCode}`, result, 3600);
        if (dto.userId) {
          await redisCache.delPattern(`history:${dto.userId}:*`);
        }
      } catch (dbError) {
        console.error('[DiagnosticsService] PostgreSQL diagnostic persistence error:', dbError);
      }
    }

    delete result.ai_provider;
    delete result.ai_model;

    return result;
  }

  private async loadImageLocationDto(
    scan: typeof diagnosticScans.$inferSelect
  ): Promise<ImageLocationRecordDto | undefined> {
    const [imgLoc] = await db
      .select()
      .from(imageLocations)
      .where(eq(imageLocations.scanId, scan.id))
      .limit(1);

    let farmName: string | null = null;
    const fId = imgLoc?.farmId ?? scan.farmId ?? null;
    if (fId) {
      const [farmRow] = await db.select().from(farms).where(eq(farms.id, fId)).limit(1);
      farmName = farmRow?.name ?? null;
    }

    if (!imgLoc) {
      if (!scan.countryCode && !scan.locationProvince && !scan.locationDistrict) {
        return {
          farmId: fId,
          farmName,
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          countryCode: null,
          adminAreas: [],
          locationLabel: null,
          imageCapturedAt: scan.imageCapturedAt?.toISOString() ?? null,
          serverUploadedAt: (scan.createdAt || new Date()).toISOString(),
          originalTimezoneOffset: null,
          locationSource: (scan.locationSource as ScanLocationSource) || 'unavailable',
          userConsented: false,
        };
      }
      return {
        farmId: fId,
        farmName,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        countryCode: scan.countryCode ?? null,
        adminAreas: scan.locationProvince
          ? [
              {
                level: 1,
                localType: 'Subdivision',
                localOfficialName: scan.locationProvince,
                englishName: scan.locationProvince,
                isAuthoritative: false,
              },
            ]
          : [],
        locationLabel: [scan.locationDistrict, scan.locationProvince].filter(Boolean).join(', ') || null,
        imageCapturedAt: scan.imageCapturedAt?.toISOString() ?? null,
        serverUploadedAt: (scan.createdAt || new Date()).toISOString(),
        originalTimezoneOffset: null,
        locationSource: (scan.locationSource as ScanLocationSource) || 'unavailable',
        userConsented: false,
      };
    }

    return {
      farmId: imgLoc.farmId ?? null,
      farmName,
      latitude: imgLoc.latitude !== null && imgLoc.latitude !== undefined ? Number(imgLoc.latitude) : null,
      longitude: imgLoc.longitude !== null && imgLoc.longitude !== undefined ? Number(imgLoc.longitude) : null,
      accuracyMeters:
        imgLoc.accuracyMeters !== null && imgLoc.accuracyMeters !== undefined
          ? Number(imgLoc.accuracyMeters)
          : null,
      countryCode: imgLoc.countryCode ?? null,
      adminAreas: imgLoc.adminAreas || [],
      locationLabel: imgLoc.locationLabel ?? null,
      imageCapturedAt: imgLoc.imageCapturedAt?.toISOString() ?? null,
      serverUploadedAt: imgLoc.serverUploadedAt.toISOString(),
      originalTimezoneOffset: imgLoc.originalTimezoneOffset ?? null,
      locationSource: (imgLoc.locationSource as ScanLocationSource) || 'unavailable',
      userConsented: Boolean(imgLoc.userConsented),
    };
  }

  public async getScanHistory(userId: string, limit = 20): Promise<DiagnosticResultDto[]> {
    const cacheKey = `history:${userId}:${limit}`;
    const cached = await redisCache.get<DiagnosticResultDto[]>(cacheKey);
    if (cached) return cached;

    try {
      const scans = await db
        .select()
        .from(diagnosticScans)
        .where(eq(diagnosticScans.userId, userId))
        .orderBy(desc(diagnosticScans.createdAt))
        .limit(limit);

      const history: DiagnosticResultDto[] = [];

      for (const s of scans) {
        const diseases = await db
          .select()
          .from(diagnosticDiseases)
          .where(eq(diagnosticDiseases.scanId, s.id));
        const location = await this.loadImageLocationDto(s);

        history.push({
          scanCode: s.scanCode,
          is_valid_plant: true,
          is_image_clear: true,
          rejection_code: 'NONE',
          image_quality: s.imageQuality as any,
          crop_detected_en: s.cropDetected,
          overall_confidence: s.overallConfidence,
          is_healthy: s.isHealthy,
          prevention_en: s.preventionAdvice || '',
          farmId: s.farmId ?? null,
          location,
          createdAt: s.createdAt?.toISOString(),
          diseases: diseases.map((d) => ({
            disease_name_en: d.diseaseName,
            severity: d.severity as any,
            confidence: d.confidence,
            description_en: d.description || '',
            symptoms_en: (d.symptoms as string[]) || [],
            treatment_en: (d.treatment as string[]) || [],
            urgency_en: d.urgency || '',
          })),
        });
      }

      await redisCache.set(cacheKey, history, 120);
      return history;
    } catch (error) {
      console.error('[DiagnosticsService] Error getting scan history from PostgreSQL:', error);
      throw new AppError('Failed to fetch scan history from database', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async getScanByCode(scanCode: string, userId?: string): Promise<DiagnosticResultDto | null> {
    if (!userId) {
      const cached = await redisCache.get<DiagnosticResultDto>(`scan:${scanCode}`);
      if (cached) return cached;
    }

    try {
      const condition = userId
        ? and(eq(diagnosticScans.scanCode, scanCode), eq(diagnosticScans.userId, userId))
        : eq(diagnosticScans.scanCode, scanCode);

      const [scan] = await db.select().from(diagnosticScans).where(condition);
      if (!scan) return null;

      const diseases = await db
        .select()
        .from(diagnosticDiseases)
        .where(eq(diagnosticDiseases.scanId, scan.id));
      const location = await this.loadImageLocationDto(scan);

      const dto: DiagnosticResultDto = {
        scanCode: scan.scanCode,
        is_valid_plant: true,
        is_image_clear: true,
        rejection_code: 'NONE',
        image_quality: scan.imageQuality as any,
        crop_detected_en: scan.cropDetected,
        overall_confidence: scan.overallConfidence,
        is_healthy: scan.isHealthy,
        prevention_en: scan.preventionAdvice || '',
        farmId: scan.farmId ?? null,
        location,
        createdAt: scan.createdAt?.toISOString(),
        diseases: diseases.map((d) => ({
          disease_name_en: d.diseaseName,
          severity: d.severity as any,
          confidence: d.confidence,
          description_en: d.description || '',
          symptoms_en: (d.symptoms as string[]) || [],
          treatment_en: (d.treatment as string[]) || [],
          urgency_en: d.urgency || '',
        })),
      };

      await redisCache.set(`scan:${scanCode}`, dto, 3600);
      return dto;
    } catch (error) {
      console.error('[DiagnosticsService] Error getting scan by code from PostgreSQL:', error);
      throw new AppError('Failed to fetch scan from database', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async deleteScan(scanCode: string, userId?: string): Promise<boolean> {
    try {
      if (userId) {
        await db
          .delete(diagnosticScans)
          .where(and(eq(diagnosticScans.scanCode, scanCode), eq(diagnosticScans.userId, userId)));
        await redisCache.delPattern(`history:${userId}:*`);
      } else {
        await db.delete(diagnosticScans).where(eq(diagnosticScans.scanCode, scanCode));
      }
      await redisCache.del(`scan:${scanCode}`);
      return true;
    } catch (error) {
      console.error('[DiagnosticsService] Error deleting scan from database:', error);
      throw new AppError('Failed to delete scan from database', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async clearHistory(userId: string): Promise<boolean> {
    try {
      await db.delete(diagnosticScans).where(eq(diagnosticScans.userId, userId));
      await redisCache.delPattern(`history:${userId}:*`);
      return true;
    } catch (error) {
      console.error('[DiagnosticsService] Error clearing scan history from database:', error);
      throw new AppError('Failed to clear scan history from database', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async getSupportedCrops(): Promise<string[]> {
    const cached = await redisCache.get<string[]>('diagnostics:supported_crops');
    if (cached) return cached;
    await redisCache.set('diagnostics:supported_crops', SUPPORTED_CROPS, 3600);
    return SUPPORTED_CROPS;
  }

  public async translateDiagnosis(
    diagnosis: DiagnosticResultDto,
    targetLanguage: string,
    apiKey?: string
  ): Promise<DiagnosticResultDto> {
    const normLang = normalizeBackendLang(targetLanguage);
    if (normLang === 'en') {
      return { ...diagnosis, language: 'en' };
    }

    const cacheKey = diagnosis.scanCode ? `translate:${diagnosis.scanCode}:${normLang}` : null;
    if (cacheKey) {
      const cached = await redisCache.get<DiagnosticResultDto>(cacheKey);
      if (cached) return cached;
    }

    const translated = await aiOrchestrator.translateDiagnosis(diagnosis, normLang, apiKey);
    if (
      cacheKey &&
      translated.language === normLang &&
      (translated.prevention_localized || translated.diseases?.[0]?.disease_name_localized)
    ) {
      await redisCache.set(cacheKey, translated, 3600);
    }
    return translated;
  }

  public async generateSpeech(
    text: string,
    language = 'en',
    voiceName?: string
  ): Promise<{ audioBase64: string; mimeType: string }> {
    const output = await aiOrchestrator.synthesizeSpeech({
      text,
      language,
      voiceName,
    });
    return {
      audioBase64: output.audioBase64,
      mimeType: output.mimeType,
    };
  }
}

export const diagnosticsService = new DiagnosticsService();
