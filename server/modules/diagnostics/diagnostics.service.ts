// ─────────────────────────────────────────────────────────────────────────────
// server/modules/diagnostics/diagnostics.service.ts
// Crop Disease Diagnostic Domain Service
// Delegates AI inference & validation to Independent AI Orchestrator + PostgreSQL + Redis
// ─────────────────────────────────────────────────────────────────────────────

import { eq, desc, and } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { diagnosticScans, diagnosticDiseases, users } from '../../../src/db/schema.ts';
import { AppError } from '../../core/types';
import { redisCache } from '../../core/redis';
import { aiOrchestrator } from '../../ai/ai.orchestrator';
import {
  IDiagnosticsModule,
  DiagnosticResultDto,
  ScanCropRequestDto,
} from './diagnostics.interface';

const SUPPORTED_CROPS = [
  'Wheat', 'Cotton', 'Rice', 'Sugarcane', 'Maize', 'Mango',
  'Tomato', 'Potato', 'Onion', 'Chili', 'Mustard', 'Sunflower',
  'Chickpea', 'Lentil', 'Banana', 'Citrus', 'Guava', 'Okra',
];

export class DiagnosticsService implements IDiagnosticsModule {
  public async analyzeAndRecordCrop(dto: ScanCropRequestDto): Promise<DiagnosticResultDto> {
    const userLang = dto.language || 'en';

    // Delegate vision triage, inference, and clinical schema validation to the independent AI service layer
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
    result.createdAt = result.createdAt || new Date().toISOString();

    // Only persist valid botanical diagnoses into PostgreSQL and warm Redis cache
    if (result.rejection_code === 'NONE') {
      try {
        if (dto.userId) {
          await db.insert(users).values({ uid: dto.userId, role: 'farmer' }).onConflictDoNothing();
        }

        const [scanRecord] = await db
          .insert(diagnosticScans)
          .values({
            scanCode,
            userId: dto.userId || null,
            clientIp: dto.clientIp || null,
            cropDetected: result.crop_detected_en,
            isHealthy: result.is_healthy,
            overallConfidence: result.overall_confidence,
            imageQuality: result.image_quality,
            preventionAdvice: result.prevention_en,
            locationProvince: dto.province || 'Punjab',
            locationDistrict: dto.district || null,
          })
          .returning();

        if (scanRecord && result.diseases && result.diseases.length > 0) {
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

  public async generateSpeech(
    text: string,
    language = 'ur',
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
