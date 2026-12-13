// ─────────────────────────────────────────────────────────────────────────────
// server/ai/ai.reliability.ts
// AI Provider Reliability Engine: Validated Models, Timeouts, Backoff Retries,
// Circuit Breakers, Token Limits, and Per-Provider Cost Accounting
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AiProviderId,
  ProviderReliabilitySnapshot,
  TokenUsageMetrics,
} from './ai.types';

export const AI_LIMITS = {
  MAX_IMAGE_BASE64_CHARS: 8_000_000, // ~6 MB decoded image cap
  MAX_OPENROUTER_TOKENS: 1800,
  MAX_TTS_CHARS: 2500,
  VISION_TIMEOUT_MS: 25_000,
  TRANSLATION_TIMEOUT_MS: 15_000,
  TTS_TIMEOUT_MS: 20_000,
  EXTERNAL_AI_TIMEOUT_MS: 15_000,
} as const;

export const VALID_GEMINI_VISION_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

export const VALID_GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
] as const;

export const OPENROUTER_FALLBACK_MODELS = [
  'google/gemini-2.5-flash',
  'openai/gpt-4o-mini',
] as const;

export const MODEL_COST_PER_1M_TOKENS: Record<string, { inputUsd: number; outputUsd: number }> = {
  'gemini-4-hydrogen': { inputUsd: 0.15, outputUsd: 0.60 },
  'gemini-3.5-flash-lite': { inputUsd: 0.075, outputUsd: 0.30 },
  'gemini-3.8-flash-lite-tts': { inputUsd: 0.50, outputUsd: 1.50 },
  'gemini-3.8-flash-tts': { inputUsd: 1.00, outputUsd: 3.00 },
  'google/gemini-2.5-pro': { inputUsd: 1.25, outputUsd: 10.00 },
  'google/gemini-2.5-flash': { inputUsd: 0.15, outputUsd: 0.60 },
  'openai/gpt-4o-mini': { inputUsd: 0.15, outputUsd: 0.60 },
};

export function estimateCallCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const rates = MODEL_COST_PER_1M_TOKENS[model] || { inputUsd: 0.25, outputUsd: 1.0 };
  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * rates.inputUsd;
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * rates.outputUsd;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}

export function buildTokenUsage(
  model: string,
  promptTokens: number = 0,
  completionTokens: number = 0,
  totalTokens?: number
): TokenUsageMetrics {
  const p = Math.max(0, Math.round(promptTokens));
  const c = Math.max(0, Math.round(completionTokens));
  const t = totalTokens !== undefined ? Math.max(p + c, Math.round(totalTokens)) : p + c;
  return {
    promptTokens: p,
    completionTokens: c,
    totalTokens: t,
    estimatedCostUsd: estimateCallCostUsd(model, p, c),
  };
}

export class AiTimeoutError extends Error {
  public readonly code = 'AI_TIMEOUT';
  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${timeoutMs}ms`);
    this.name = 'AiTimeoutError';
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new AiTimeoutError(label, timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function isTransientAiError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof AiTimeoutError) return false; // Fail over quickly on full timeout
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as any)?.status ?? (err as any)?.statusCode;
  if (typeof status === 'number') {
    if (status === 429 || (status >= 500 && status <= 599)) return true;
    if (status === 400 || status === 401 || status === 403 || status === 404) return false;
  }
  return /429|RESOURCE_EXHAUSTED|503|502|504|ECONNRESET|ETIMEDOUT|fetch failed|network/i.test(msg);
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 2);
  const baseDelayMs = Math.max(50, options.baseDelayMs ?? 300);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isTransientAiError(err)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 100);
      await new Promise((r) => setTimeout(r, baseDelayMs * attempt + jitter));
    }
  }

  throw lastError;
}

interface ProviderAccumulator {
  requests: number;
  successes: number;
  failures: number;
  timeouts: number;
  consecutiveFailures: number;
  openUntil: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedCostUsd: number;
  totalLatencyMs: number;
  lastError?: string;
}

export class ProviderCircuitTracker {
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private stats = new Map<AiProviderId, ProviderAccumulator>();

  constructor(failureThreshold = 3, cooldownMs = 30_000) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
  }

  private ensure(provider: AiProviderId): ProviderAccumulator {
    let entry = this.stats.get(provider);
    if (!entry) {
      entry = {
        requests: 0,
        successes: 0,
        failures: 0,
        timeouts: 0,
        consecutiveFailures: 0,
        openUntil: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        estimatedCostUsd: 0,
        totalLatencyMs: 0,
      };
      this.stats.set(provider, entry);
    }
    return entry;
  }

  public isAvailable(provider: AiProviderId, now = Date.now()): boolean {
    const entry = this.ensure(provider);
    if (entry.openUntil > now) return false;
    return true;
  }

  public recordSuccess(
    provider: AiProviderId,
    latencyMs: number,
    usage?: TokenUsageMetrics
  ): void {
    const entry = this.ensure(provider);
    entry.requests += 1;
    entry.successes += 1;
    entry.consecutiveFailures = 0;
    entry.openUntil = 0;
    entry.totalLatencyMs += Math.max(0, latencyMs);
    if (usage) {
      entry.totalInputTokens += usage.promptTokens;
      entry.totalOutputTokens += usage.completionTokens;
      entry.estimatedCostUsd =
        Math.round((entry.estimatedCostUsd + usage.estimatedCostUsd) * 1_000_000) / 1_000_000;
    }
  }

  public recordFailure(
    provider: AiProviderId,
    latencyMs: number,
    error: unknown,
    now = Date.now()
  ): void {
    const entry = this.ensure(provider);
    entry.requests += 1;
    entry.failures += 1;
    entry.consecutiveFailures += 1;
    entry.totalLatencyMs += Math.max(0, latencyMs);
    if (error instanceof AiTimeoutError) {
      entry.timeouts += 1;
    }
    entry.lastError = error instanceof Error ? error.message : String(error);
    if (entry.consecutiveFailures >= this.failureThreshold) {
      entry.openUntil = now + this.cooldownMs;
    }
  }

  public getSnapshots(
    providers: AiProviderId[] = ['gemini', 'openrouter', 'external-ai-service'],
    now = Date.now()
  ): ProviderReliabilitySnapshot[] {
    return providers.map((provider) => {
      const e = this.ensure(provider);
      const cooldownRemainingMs = e.openUntil > now ? e.openUntil - now : 0;
      return {
        provider,
        circuitState: cooldownRemainingMs > 0 ? 'open' : 'closed',
        cooldownRemainingMs,
        requests: e.requests,
        successes: e.successes,
        failures: e.failures,
        timeouts: e.timeouts,
        consecutiveFailures: e.consecutiveFailures,
        totalInputTokens: e.totalInputTokens,
        totalOutputTokens: e.totalOutputTokens,
        estimatedCostUsd: e.estimatedCostUsd,
        avgLatencyMs: e.requests > 0 ? Math.round(e.totalLatencyMs / e.requests) : 0,
        ...(e.lastError ? { lastError: e.lastError } : {}),
      };
    });
  }

  public reset(): void {
    this.stats.clear();
  }
}

export const aiCircuitTracker = new ProviderCircuitTracker();
