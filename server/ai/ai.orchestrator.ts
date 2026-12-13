// ─────────────────────────────────────────────────────────────────────────────
// server/ai/ai.orchestrator.ts
// Independent AI Service Layer Orchestrator (Decoupled from HTTP & Database)
// Bidirectional multi-provider failover, circuit breakers, timeouts & cost tracking
// ─────────────────────────────────────────────────────────────────────────────

import { config } from '../core/config';
import { AppError } from '../core/types';
import { geminiAiProvider, type GeminiAiProvider } from './providers/gemini.provider';
import { openRouterAiProvider, type OpenRouterAiProvider } from './providers/openrouter.provider';
import {
  AI_LIMITS,
  AiTimeoutError,
  OPENROUTER_FALLBACK_MODELS,
  ProviderCircuitTracker,
  VALID_GEMINI_TTS_MODELS,
  VALID_GEMINI_VISION_MODELS,
  aiCircuitTracker,
} from './ai.reliability';
import {
  PIPELINE_VERSION,
  buildDiagnosticPrompt,
  buildDiagnosisTranslationPrompt,
  getLocalizedAiMessage,
  mergeTranslatedDiagnosis,
  normalizeBackendLang,
  validateAndSanitizeImageInput,
  validateClinicalDiagnosisOutput,
} from './pipeline/diagnostic-pipeline';
import type { DiagnosticResultDto } from '../modules/diagnostics/diagnostics.interface';
import type {
  AiPipelineCapabilities,
  AiProviderId,
  PipelineStageTrace,
  RawVisionResponse,
  SpeechSynthesisOutput,
  SpeechSynthesisPayload,
  ValidatedDiagnosisOutput,
  VisionDiagnosticPayload,
} from './ai.types';

export interface AiOrchestratorDependencies {
  geminiProvider?: Pick<
    GeminiAiProvider,
    'isConfigured' | 'analyzeCropImage' | 'translateStructuredJson' | 'synthesizeSpeech'
  >;
  openRouterProvider?: Pick<OpenRouterAiProvider, 'analyzeCropImage'>;
  circuitTracker?: ProviderCircuitTracker;
  externalServiceUrl?: string;
}

export class AiOrchestratorService {
  private readonly externalServiceUrl: string;
  private readonly gemini: NonNullable<AiOrchestratorDependencies['geminiProvider']>;
  private readonly openRouter: NonNullable<AiOrchestratorDependencies['openRouterProvider']>;
  private readonly tracker: ProviderCircuitTracker;

  constructor(deps: AiOrchestratorDependencies = {}) {
    this.externalServiceUrl =
      deps.externalServiceUrl !== undefined
        ? deps.externalServiceUrl.trim()
        : process.env.AI_SERVICE_URL?.trim() || '';
    this.gemini = deps.geminiProvider || geminiAiProvider;
    this.openRouter = deps.openRouterProvider || openRouterAiProvider;
    this.tracker = deps.circuitTracker || aiCircuitTracker;
  }

  public getPipelineStatus(): AiPipelineCapabilities {
    const primaryConfigured = this.gemini.isConfigured();
    const secondaryConfigured = Boolean(
      (config.openRouterApiKey || process.env.OPENROUTER_API_KEY || '').trim()
    );

    const visionProviders = ['gemini', 'openrouter'];
    if (this.externalServiceUrl) {
      visionProviders.unshift('external-ai-service');
    }

    return {
      orchestrationMode: this.externalServiceUrl
        ? 'external-microservice'
        : 'in-process-independent-layer',
      externalServiceConfigured: Boolean(this.externalServiceUrl),
      pipelineVersion: PIPELINE_VERSION,
      stages: ['input-validation', 'vision-inference', 'clinical-validation', 'speech-synthesis'],
      visionProviders,
      visionModels: {
        gemini: VALID_GEMINI_VISION_MODELS,
        openrouter: OPENROUTER_FALLBACK_MODELS,
      },
      ttsModels: VALID_GEMINI_TTS_MODELS,
      visionConfigured: primaryConfigured || secondaryConfigured || Boolean(this.externalServiceUrl),
      limits: {
        maxImageBase64Chars: AI_LIMITS.MAX_IMAGE_BASE64_CHARS,
        maxOpenRouterTokens: AI_LIMITS.MAX_OPENROUTER_TOKENS,
        maxTtsChars: AI_LIMITS.MAX_TTS_CHARS,
        visionTimeoutMs: AI_LIMITS.VISION_TIMEOUT_MS,
        translationTimeoutMs: AI_LIMITS.TRANSLATION_TIMEOUT_MS,
        ttsTimeoutMs: AI_LIMITS.TTS_TIMEOUT_MS,
      },
      providerReliability: this.tracker.getSnapshots(),
    };
  }

  private async tryExternalAiService(
    payload: VisionDiagnosticPayload
  ): Promise<ValidatedDiagnosisOutput | null> {
    if (!this.externalServiceUrl) return null;
    if (!this.tracker.isAvailable('external-ai-service')) return null;

    const startedAt = Date.now();
    try {
      const response = await fetch(`${this.externalServiceUrl.replace(/\/$/, '')}/diagnose`, {
        method: 'POST',
        signal: AbortSignal.timeout(AI_LIMITS.EXTERNAL_AI_TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.AI_SERVICE_TOKEN
            ? { Authorization: `Bearer ${process.env.AI_SERVICE_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const err = new Error(`External AI service returned HTTP ${response.status}`);
        this.tracker.recordFailure('external-ai-service', Date.now() - startedAt, err);
        return null;
      }

      const body = await response.json();
      if (body?.diagnosis) {
        this.tracker.recordSuccess('external-ai-service', Date.now() - startedAt, body.usage);
        return {
          diagnosis: {
            ...body.diagnosis,
            ai_provider: body.diagnosis.ai_provider || 'external-ai-service',
          },
          pipelineVersion: body.pipelineVersion || PIPELINE_VERSION,
          trace: Array.isArray(body.trace) ? body.trace : [],
          usage: body.usage,
        };
      }

      this.tracker.recordFailure(
        'external-ai-service',
        Date.now() - startedAt,
        new Error('External AI service returned empty diagnosis')
      );
    } catch (err: any) {
      const normalizedErr =
        err?.name === 'TimeoutError' || err?.name === 'AbortError'
          ? new AiTimeoutError('External AI Service', AI_LIMITS.EXTERNAL_AI_TIMEOUT_MS)
          : err;
      this.tracker.recordFailure('external-ai-service', Date.now() - startedAt, normalizedErr);
      console.warn('[AiOrchestrator] External AI service fallback triggered:', normalizedErr);
    }
    return null;
  }

  public async diagnoseCropLeaf(
    payload: VisionDiagnosticPayload
  ): Promise<ValidatedDiagnosisOutput> {
    const userLang = normalizeBackendLang(payload.language);
    const trace: PipelineStageTrace[] = [];

    if (!payload.imageBase64) {
      throw new AppError(getLocalizedAiMessage(userLang, 'imageRequired'), 400, 'INVALID_IMAGE');
    }

    // ── Stage 1: Input Validation & Image Quality Triage ─────────────────────
    const t1 = Date.now();
    const sanitized = validateAndSanitizeImageInput(payload.imageBase64, userLang);
    if (sanitized.oversized) {
      trace.push({
        stage: 'input-validation',
        status: 'failed',
        durationMs: Date.now() - t1,
        detail: `Payload exceeded max limit (${AI_LIMITS.MAX_IMAGE_BASE64_CHARS} chars)`,
      });
      throw new AppError(
        'Image payload exceeds maximum supported size (~6 MB). Please upload a smaller or compressed photo.',
        413,
        'IMAGE_TOO_LARGE'
      );
    }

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
        usage: externalResult.usage,
      };
    }

    // ── Stage 2 & 3: Resilient Multi-Provider Failover + Clinical Validation ─
    const t2 = Date.now();
    const cropHint = payload.cropName?.trim() || '';
    const prompt = buildDiagnosticPrompt(cropHint, userLang);

    const openRouterKey = (
      payload.openRouterApiKey ||
      config.openRouterApiKey ||
      process.env.OPENROUTER_API_KEY ||
      ''
    ).trim();

    const geminiConfigured = this.gemini.isConfigured(payload.apiKey);
    const openRouterConfigured = openRouterKey.length > 0;

    const configuredOrder: Array<'gemini' | 'openrouter'> = [];
    if (payload.openRouterApiKey?.trim() && openRouterConfigured) {
      configuredOrder.push('openrouter');
      if (geminiConfigured) configuredOrder.push('gemini');
    } else {
      if (geminiConfigured) configuredOrder.push('gemini');
      if (openRouterConfigured) configuredOrder.push('openrouter');
    }

    if (configuredOrder.length === 0) {
      trace.push({
        stage: 'vision-inference',
        status: 'failed',
        durationMs: Date.now() - t2,
        detail: 'No AI vision provider API key is configured',
      });
      throw new AppError(getLocalizedAiMessage(userLang, 'aiFailed'), 503, 'AI_NOT_CONFIGURED');
    }

    const availableProviders = configuredOrder.filter((provider) =>
      this.tracker.isAvailable(provider)
    );

    if (availableProviders.length === 0) {
      trace.push({
        stage: 'vision-inference',
        status: 'failed',
        durationMs: Date.now() - t2,
        detail: `All configured AI provider circuits are open (${configuredOrder.join(', ')})`,
      });
      throw new AppError(getLocalizedAiMessage(userLang, 'aiFailed'), 503, 'AI_CIRCUIT_OPEN');
    }

    const failureDetails: string[] = [];

    for (const providerId of availableProviders) {
      const attemptStart = Date.now();
      try {
        let rawResult: RawVisionResponse;
        if (providerId === 'openrouter') {
          const openRouterModel = payload.openRouterModel || config.openRouterModel;
          rawResult = await this.openRouter.analyzeCropImage(
            sanitized.cleanBase64,
            sanitized.mimeType,
            prompt,
            openRouterKey,
            openRouterModel
          );
        } else {
          rawResult = await this.gemini.analyzeCropImage(
            sanitized.cleanBase64,
            sanitized.mimeType,
            prompt,
            payload.apiKey
          );
        }

        const t3 = Date.now();
        const validated = validateClinicalDiagnosisOutput(rawResult.rawText, cropHint, userLang);
        if (!validated) {
          const schemaErr = new Error(`${providerId} (${rawResult.model}) returned invalid clinical JSON schema`);
          this.tracker.recordFailure(providerId, Date.now() - attemptStart, schemaErr);
          failureDetails.push(schemaErr.message);
          continue;
        }

        this.tracker.recordSuccess(providerId, Date.now() - attemptStart, rawResult.usage);
        validated.ai_provider = rawResult.provider;
        validated.ai_model = rawResult.model;

        trace.push({
          stage: 'vision-inference',
          status: 'passed',
          durationMs: Date.now() - attemptStart,
          detail: `provider=${rawResult.provider}, model=${rawResult.model}, tokens=${rawResult.usage?.totalTokens ?? 0}, costUsd=${rawResult.usage?.estimatedCostUsd ?? 0}`,
        });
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
          usage: rawResult.usage,
        };
      } catch (err: any) {
        this.tracker.recordFailure(providerId as AiProviderId, Date.now() - attemptStart, err);
        failureDetails.push(`${providerId}: ${err?.message || 'unknown error'}`);
        console.warn(`[AiOrchestrator] Provider ${providerId} failed, evaluating failover:`, err?.message || err);
      }
    }

    trace.push({
      stage: 'vision-inference',
      status: 'failed',
      durationMs: Date.now() - t2,
      detail: `All available providers failed: ${failureDetails.join(' | ')}`,
    });
    throw new AppError(getLocalizedAiMessage(userLang, 'aiFailed'), 503, 'AI_ANALYSIS_FAILED');
  }

  public async translateDiagnosis(
    diagnosis: DiagnosticResultDto,
    targetLanguage: string,
    customApiKey?: string
  ): Promise<DiagnosticResultDto> {
    const normLang = normalizeBackendLang(targetLanguage);
    if (normLang === 'en') {
      return {
        ...diagnosis,
        language: 'en',
      };
    }

    if (!this.tracker.isAvailable('gemini')) {
      return diagnosis;
    }

    const startedAt = Date.now();
    try {
      const prompt = buildDiagnosisTranslationPrompt(diagnosis, normLang);
      const raw = await this.gemini.translateStructuredJson(prompt, customApiKey);
      if (!raw || !raw.rawText) {
        this.tracker.recordFailure(
          'gemini',
          Date.now() - startedAt,
          new Error('Translation returned empty response')
        );
        return diagnosis;
      }

      this.tracker.recordSuccess('gemini', Date.now() - startedAt, raw.usage);
      return mergeTranslatedDiagnosis(diagnosis, raw.rawText, normLang);
    } catch (err) {
      this.tracker.recordFailure('gemini', Date.now() - startedAt, err);
      return diagnosis;
    }
  }

  public async synthesizeSpeech(payload: SpeechSynthesisPayload): Promise<SpeechSynthesisOutput> {
    const text = payload.text?.trim();
    if (!text) {
      throw new AppError('Text is required for audio narration', 400, 'VALIDATION_ERROR');
    }

    if (!this.tracker.isAvailable('gemini')) {
      throw new AppError('Audio narration service temporarily unavailable', 503, 'AI_CIRCUIT_OPEN');
    }

    const startedAt = Date.now();
    try {
      const output = await this.gemini.synthesizeSpeech(
        text,
        normalizeBackendLang(payload.language),
        payload.voiceName,
        payload.apiKey
      );

      if (!output) {
        const err = new Error('TTS narration returned empty audio payload');
        this.tracker.recordFailure('gemini', Date.now() - startedAt, err);
        throw new AppError('Failed to generate audio narration', 502, 'AI_TTS_FAILED');
      }

      this.tracker.recordSuccess('gemini', Date.now() - startedAt);
      return output;
    } catch (err) {
      if (!(err instanceof AppError)) {
        this.tracker.recordFailure('gemini', Date.now() - startedAt, err);
      }
      if (err instanceof AppError) throw err;
      throw new AppError('Failed to generate audio narration', 502, 'AI_TTS_FAILED');
    }
  }
}

export const aiOrchestrator = new AiOrchestratorService();
