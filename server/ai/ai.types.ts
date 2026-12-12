// ─────────────────────────────────────────────────────────────────────────────
// server/ai/ai.types.ts
// Independent AI Orchestration Contracts & Validated Diagnostic Pipeline Types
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

export interface RawVisionResponse {
  rawText: string;
  provider: AiProviderId;
  model: string;
}

export interface ValidatedDiagnosisOutput {
  diagnosis: DiagnosticResultDto;
  pipelineVersion: string;
  trace: PipelineStageTrace[];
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

export interface AiPipelineCapabilities {
  orchestrationMode: 'external-microservice' | 'in-process-independent-layer';
  externalServiceConfigured: boolean;
  pipelineVersion: string;
  stages: string[];
  visionProviders: string[];
  ttsModels: string[];
  visionConfigured: boolean;
}
