// ─────────────────────────────────────────────────────────────────────────────
// server/ai/providers/openrouter.provider.ts
// OpenRouter Multi-Model Vision Adapter
// ─────────────────────────────────────────────────────────────────────────────

import { config } from '../../core/config';
import type { RawVisionResponse } from '../ai.types';

export class OpenRouterAiProvider {
  public async analyzeCropImage(
    cleanBase64: string,
    mimeType: string,
    prompt: string,
    apiKey: string,
    modelName?: string
  ): Promise<RawVisionResponse | null> {
    const model = modelName || config.openRouterModel || 'google/gemini-2.5-pro';
    const dataUri = `data:${mimeType};base64,${cleanBase64}`;

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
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
          response_format: { type: 'json_object' },
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`[OpenRouterAiProvider] API error (${response.status}):`, errText);
        return null;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (content && typeof content === 'string') {
        return {
          rawText: content,
          provider: 'openrouter',
          model,
        };
      }
    } catch (e) {
      console.error('[OpenRouterAiProvider] Call exception:', e);
    }

    return null;
  }
}

export const openRouterAiProvider = new OpenRouterAiProvider();
