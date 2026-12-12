// ─────────────────────────────────────────────────────────────────────────────
// server/ai/ai.orchestrator.ts
// Independent AI Service Layer Orchestrator (Decoupled from HTTP & Database)
// Supports optional external AI_SERVICE_URL microservice or specialized in-process vision providers
// ─────────────────────────────────────────────────────────────────────────────

import { config } from '../core/config';
import { AppError } from '../core/types';
import { geminiAiProvider } from './providers/gemini.provider';
import { openRouterAiProvider } from './providers/openrouter.provider';
import {
  PIPELINE_VERSION,
  buildDiagnosticPrompt,
  getLocalizedAiMessage,
  validateAndSanitizeImageInput,
  validateClinicalDiagnosisOutput,
} from './pipeline/diagnostic-pipeline';
import type {
  AiPipelineCapabilities,
  PipelineStageTrace,
  SpeechSynthesisOutput,
  SpeechSynthesisPayload,
  ValidatedDiagnosisOutput,
  VisionDiagnosticPayload,
} from './ai.types';

export class AiOrchestratorService {
  private readonly externalServiceUrl = process.env.AI_SERVICE_URL?.trim() || '';

  public getPipelineStatus(): AiPipelineCapabilities {
    const primaryConfigured = !!(
      process.env.GEMINI_API_KEY ||
      config.geminiApiKey ||
      process.env.VITE_GEMINI_API_KEY
    );
    const secondaryConfigured = !!(
      config.openRouterApiKey || process.env.OPENROUTER_API_KEY
    );

    return {
      orchestrationMode: this.externalServiceUrl
        ? 'external-microservice'
        : 'in-process-independent-layer',
      externalServiceConfigured: Boolean(this.externalServiceUrl),
      pipelineVersion: PIPELINE_VERSION,
      stages: ['input-validation', 'vision-inference', 'clinical-validation', 'speech-synthesis'],
      visionProviders: ['primary-vision', 'fallback-vision'],
      ttsModels: ['studio-narration'],
      visionConfigured: primaryConfigured || secondaryConfigured,
    };
  }

  private async tryExternalAiService(
    payload: VisionDiagnosticPayload
  ): Promise<ValidatedDiagnosisOutput | null> {
    if (!this.externalServiceUrl) return null;
    try {
      const response = await fetch(`${this.externalServiceUrl.replace(/\/$/, '')}/diagnose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.AI_SERVICE_TOKEN
            ? { Authorization: `Bearer ${process.env.AI_SERVICE_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) return null;
      const body = await response.json();
      if (body?.diagnosis) {
        return {
          diagnosis: {
            ...body.diagnosis,
            ai_provider: body.diagnosis.ai_provider || 'external-ai-service',
          },
          pipelineVersion: body.pipelineVersion || PIPELINE_VERSION,
          trace: Array.isArray(body.trace) ? body.trace : [],
        };
      }
    } catch (err) {
      console.warn('[AiOrchestrator] External AI service fallback triggered:', err);
    }
    return null;
  }

  public async diagnoseCropLeaf(
    payload: VisionDiagnosticPayload
  ): Promise<ValidatedDiagnosisOutput> {
    const userLang = payload.language || 'en';
    const trace: PipelineStageTrace[] = [];

    if (!payload.imageBase64) {
      throw new AppError(getLocalizedAiMessage(userLang, 'imageRequired'), 400, 'INVALID_IMAGE');
    }

    // ── Stage 1: Input Validation & Image Quality Triage ─────────────────────
    const t1 = Date.now();
    const sanitized = validateAndSanitizeImageInput(payload.imageBase64, userLang);
    if (!sanitized.isViable && sanitized.triageRejection) {
      trace.push({
        stage: 'input-validation',
        status: 'failed',
        durationMs: Date.now() - t1,
        detail: 'Image payload below minimum diagnostic threshold',
      });
      return {
        diagnosis: sanitized.triageRejection,
        pipelineVersion: PIPELINE_VERSION,
        trace,
      };
    }
    trace.push({
      stage: 'input-validation',
      status: 'passed',
      durationMs: Date.now() - t1,
      detail: `MIME=${sanitized.mimeType}, payloadChars=${sanitized.cleanBase64.length}`,
    });

    // Optional delegation to independent external AI microservice
    const externalResult = await this.tryExternalAiService(payload);
    if (externalResult) {
      return {
        diagnosis: externalResult.diagnosis,
        pipelineVersion: externalResult.pipelineVersion,
        trace: [...trace, ...externalResult.trace],
      };
    }

    // ── Stage 2: Specialized Vision Model Inference ──────────────────────────
    const t2 = Date.now();
    const cropHint = payload.cropName?.trim() || '';
    const prompt = buildDiagnosticPrompt(cropHint, userLang);

    const openRouterKey =
      payload.openRouterApiKey ||
      config.openRouterApiKey ||
      process.env.OPENROUTER_API_KEY ||
      '';

    let rawResult = null;
    if (openRouterKey) {
      const openRouterModel = payload.openRouterModel || config.openRouterModel;
      rawResult = await openRouterAiProvider.analyzeCropImage(
        sanitized.cleanBase64,
        sanitized.mimeType,
        prompt,
        openRouterKey,
        openRouterModel
      );
    }

    if (!rawResult) {
      rawResult = await geminiAiProvider.analyzeCropImage(
        sanitized.cleanBase64,
        sanitized.mimeType,
        prompt,
        payload.apiKey
      );
    }

    if (!rawResult) {
      trace.push({
        stage: 'vision-inference',
        status: 'failed',
        durationMs: Date.now() - t2,
        detail: 'Vision inference engine unavailable',
      });
      throw new AppError(getLocalizedAiMessage(userLang, 'aiFailed'), 503, 'AI_ANALYSIS_FAILED');
    }

    trace.push({
      stage: 'vision-inference',
      status: 'passed',
      durationMs: Date.now() - t2,
      detail: 'Pathology vision analysis completed',
    });

    // ── Stage 3: Clinical Schema & Safety Validation ─────────────────────────
    const t3 = Date.now();
    const validated = validateClinicalDiagnosisOutput(rawResult.rawText, cropHint, userLang);
    if (!validated) {
      trace.push({
        stage: 'clinical-validation',
        status: 'failed',
        durationMs: Date.now() - t3,
        detail: 'Model response failed clinical JSON schema validation',
      });
      throw new AppError(getLocalizedAiMessage(userLang, 'aiFailed'), 503, 'AI_VALIDATION_FAILED');
    }

    validated.ai_provider = rawResult.provider;
    validated.ai_model = rawResult.model;

    trace.push({
      stage: 'clinical-validation',
      status: 'passed',
      durationMs: Date.now() - t3,
      detail: `rejection=${validated.rejection_code}, diseases=${validated.diseases?.length || 0}`,
    });

    return {
      diagnosis: validated,
      pipelineVersion: PIPELINE_VERSION,
      trace,
    };
  }

  public async synthesizeSpeech(payload: SpeechSynthesisPayload): Promise<SpeechSynthesisOutput> {
    const text = payload.text?.trim();
    if (!text) {
      throw new AppError('Text is required for audio narration', 400, 'VALIDATION_ERROR');
    }

    const output = await geminiAiProvider.synthesizeSpeech(
      text,
      payload.language || 'ur',
      payload.voiceName,
      payload.apiKey
    );

    if (!output) {
      throw new AppError(
        'Failed to generate audio narration',
        502,
        'AI_TTS_FAILED'
      );
    }

    return output;
  }
}

export const aiOrchestrator = new AiOrchestratorService();
