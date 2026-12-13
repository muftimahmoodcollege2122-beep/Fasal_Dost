// ─────────────────────────────────────────────────────────────────────────────
// server/ai/providers/openrouter.provider.ts
// OpenRouter Multi-Model Vision Adapter with Timeouts, Fallbacks & Usage Metrics
// ─────────────────────────────────────────────────────────────────────────────

import { config } from '../../core/config';
import type { RawVisionResponse } from '../ai.types';
import {
  AI_LIMITS,
  OPENROUTER_FALLBACK_MODELS,
  buildTokenUsage,
  retryWithBackoff,
} from '../ai.reliability';

export class OpenRouterAiProvider {
  public async analyzeCropImage(
    cleanBase64: string,
    mimeType: string,
    prompt: string,
    apiKey: string,
    modelName?: string
  ): Promise<RawVisionResponse> {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('OpenRouter API key is not configured');
    }

    const primaryModel = modelName || config.openRouterModel || 'google/gemini-2.5-flash';
    const candidateModels = Array.from(
      new Set([primaryModel, ...OPENROUTER_FALLBACK_MODELS])
    );
    const dataUri = `data:${mimeType};base64,${cleanBase64}`;

    let lastErr: unknown = new Error('No OpenRouter vision model succeeded');

    for (const model of candidateModels) {
      try {
        const result = await retryWithBackoff(
          async () => {
            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              signal: AbortSignal.timeout(AI_LIMITS.VISION_TIMEOUT_MS),
              headers: {
                Authorization: `Bearer ${apiKey.trim()}`,
                'HTTP-Referer': 'https://fasaldost.pk',
                'X-Title': 'FasalDost AI Agronomist',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model,
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: prompt },
                      { type: 'image_url', image_url: { url: dataUri } },
                    ],
                  },
                ],
                temperature: 0.1,
                max_tokens: AI_LIMITS.MAX_OPENROUTER_TOKENS,
                response_format: { type: 'json_object' },
              }),
            });

            if (!response.ok) {
              const errText = await response.text();
              const err: any = new Error(`OpenRouter API error (${response.status}): ${errText}`);
              err.status = response.status;
              throw err;
            }

            const data = await response.json();
            const content = data.choices?.[0]?.message?.content;
            if (!content || typeof content !== 'string') {
              throw new Error(`OpenRouter model ${model} returned empty content`);
            }

            const usage = buildTokenUsage(
              model,
              data.usage?.prompt_tokens || 0,
              data.usage?.completion_tokens || 0,
              data.usage?.total_tokens
            );

            return {
              rawText: content,
              provider: 'openrouter' as const,
              model,
              usage,
            };
          },
          { maxAttempts: 2, baseDelayMs: 350 }
        );

        return result;
      } catch (err) {
        lastErr = err;
        console.warn(`[OpenRouterAiProvider] Model ${model} error:`, err);
      }
    }

    throw lastErr;
  }
}

export const openRouterAiProvider = new OpenRouterAiProvider();
