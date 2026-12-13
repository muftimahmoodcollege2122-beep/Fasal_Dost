// ─────────────────────────────────────────────────────────────────────────────
// server/ai/ai.types.ts
// Independent AI Orchestration Contracts, Reliability & Cost Telemetry Types
// ─────────────────────────────────────────────────────────────────────────────

import type { DiagnosticResultDto } from '../modules/diagnostics/diagnostics.interface';

export type AiProviderId = 'gemini' | 'openrouter' | 'external-ai-service' | 'local-triage';

export interface PipelineStageTrace {
  stage: 'input-validation' | 'vision-inference' | 'clinical-validation' | 'speech-synthesis';
  status: 'passed' | 'skipped' | 'failed';
  durationMs: number;
  detail?: string;
}

export interface VisionDiagnosticPayload {
  imageBase64: string;
  cropName?: string;
  language: string;
  apiKey?: string;
  openRouterApiKey?: string;
  openRouterModel?: string;
}

export interface TokenUsageMetrics {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface RawVisionResponse {
  rawText: string;
  provider: AiProviderId;
  model: string;
  usage?: TokenUsageMetrics;
}

export interface ValidatedDiagnosisOutput {
  diagnosis: DiagnosticResultDto;
  pipelineVersion: string;
  trace: PipelineStageTrace[];
  usage?: TokenUsageMetrics;
}

export interface SpeechSynthesisPayload {
  text: string;
  language?: string;
  voiceName?: string;
  apiKey?: string;
}

export interface SpeechSynthesisOutput {
  audioBase64: string;
  mimeType: string;
  provider: AiProviderId;
  model: string;
}

export interface ProviderReliabilitySnapshot {
  provider: AiProviderId;
  circuitState: 'closed' | 'open';
  cooldownRemainingMs: number;
  requests: number;
  successes: number;
  failures: number;
  timeouts: number;
  consecutiveFailures: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  lastError?: string;
}

export interface AiPipelineCapabilities {
  orchestrationMode: 'external-microservice' | 'in-process-independent-layer';
  externalServiceConfigured: boolean;
  pipelineVersion: string;
  stages: string[];
  visionProviders: string[];
  visionModels: {
    gemini: readonly string[];
    openrouter: readonly string[];
  };
  ttsModels: readonly string[];
  visionConfigured: boolean;
  limits: {
    maxImageBase64Chars: number;
    maxOpenRouterTokens: number;
    maxTtsChars: number;
    visionTimeoutMs: number;
    translationTimeoutMs: number;
    ttsTimeoutMs: number;
  };
  providerReliability: ProviderReliabilitySnapshot[];
}
