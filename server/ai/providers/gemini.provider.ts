// ─────────────────────────────────────────────────────────────────────────────
// server/ai/providers/gemini.provider.ts
// Specialized Google Gemini Vision & Studio TTS Adapter (@google/genai)
// Uses verified active models, dedicated v1beta TTS client, timeouts, & cost usage
// ─────────────────────────────────────────────────────────────────────────────

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { config } from '../../core/config';
import type { RawVisionResponse, SpeechSynthesisOutput } from '../ai.types';
import {
  AI_LIMITS,
  VALID_GEMINI_TTS_MODELS,
  VALID_GEMINI_VISION_MODELS,
  buildTokenUsage,
  retryWithBackoff,
  withTimeout,
} from '../ai.reliability';

export const GEMINI_VISION_MODELS = VALID_GEMINI_VISION_MODELS;
export const GEMINI_TTS_MODELS = VALID_GEMINI_TTS_MODELS;

const DIAGNOSTIC_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    crop_detected_en: { type: Type.STRING },
    crop_detected_localized: { type: Type.STRING },
    is_healthy: { type: Type.BOOLEAN },
    overall_confidence: { type: Type.NUMBER },
    rejection_code: { type: Type.STRING },
    rejection_reason_en: { type: Type.STRING },
    rejection_reason_localized: { type: Type.STRING },
    diseases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          disease_name_en: { type: Type.STRING },
          disease_name_localized: { type: Type.STRING },
          severity: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          description_en: { type: Type.STRING },
          description_localized: { type: Type.STRING },
          symptoms_en: { type: Type.ARRAY, items: { type: Type.STRING } },
          symptoms_localized: { type: Type.ARRAY, items: { type: Type.STRING } },
          treatment_en: { type: Type.ARRAY, items: { type: Type.STRING } },
          treatment_localized: { type: Type.ARRAY, items: { type: Type.STRING } },
          urgency_en: { type: Type.STRING },
          urgency_localized: { type: Type.STRING },
        },
      },
    },
    prevention_en: { type: Type.STRING },
    prevention_localized: { type: Type.STRING },
  },
  required: ['crop_detected_en', 'is_healthy', 'overall_confidence', 'rejection_code', 'diseases', 'prevention_en'],
};

export class GeminiAiProvider {
  private resolveApiKey(customApiKey?: string): string | null {
    const serverKey =
      process.env.GEMINI_API_KEY ||
      config.geminiApiKey ||
      process.env.VITE_GEMINI_API_KEY ||
      '';

    const key =
      customApiKey && customApiKey.trim().length > 15 && !customApiKey.includes('placeholder')
        ? customApiKey.trim()
        : serverKey;

    if (!key || key.includes('placeholder') || key.length < 15) return null;
    return key;
  }

  public isConfigured(customApiKey?: string): boolean {
    return this.resolveApiKey(customApiKey) !== null;
  }

  public createClient(customApiKey?: string): GoogleGenAI | null {
    const key = this.resolveApiKey(customApiKey);
    if (!key) return null;

    try {
      return new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (e) {
      console.warn('[GeminiAiProvider] Failed to initialize GoogleGenAI client:', e);
      return null;
    }
  }

  public createTtsClient(customApiKey?: string): GoogleGenAI | null {
    const key = this.resolveApiKey(customApiKey);
    if (!key) return null;

    try {
      return new GoogleGenAI({
        apiKey: key,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (e) {
      console.warn('[GeminiAiProvider] Failed to initialize v1beta TTS GoogleGenAI client:', e);
      return null;
    }
  }

  public async analyzeCropImage(
    cleanBase64: string,
    mimeType: string,
    prompt: string,
    customApiKey?: string
  ): Promise<RawVisionResponse> {
    const ai = this.createClient(customApiKey);
    if (!ai) {
      throw new Error('Gemini API key is not configured');
    }

    let lastErr: unknown = new Error('No Gemini vision model succeeded');

    for (const modelName of GEMINI_VISION_MODELS) {
      try {
        const response = await retryWithBackoff(
          () =>
            withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        mimeType,
                        data: cleanBase64,
                      },
                    },
                    {
                      text: prompt,
                    },
                  ],
                },
                config: {
                  systemInstruction:
                    'Return concise, accurate clinical JSON strictly following the provided schema. Keep arrays concise (2-4 items max).',
                  responseMimeType: 'application/json',
                  responseSchema: DIAGNOSTIC_RESPONSE_SCHEMA,
                  seed: 42,
                  ...(modelName.startsWith('gemini-4')
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                },
              }),
              AI_LIMITS.VISION_TIMEOUT_MS,
              `Gemini vision (${modelName})`
            ),
          { maxAttempts: 2, baseDelayMs: 350 }
        );

        const text = response.text;
        if (text && text.trim()) {
          const meta = response.usageMetadata;
          return {
            rawText: text,
            provider: 'gemini',
            model: modelName,
            usage: buildTokenUsage(
              modelName,
              meta?.promptTokenCount || 0,
              meta?.candidatesTokenCount || 0,
              meta?.totalTokenCount
            ),
          };
        }
      } catch (err) {
        lastErr = err;
        console.warn(`[GeminiAiProvider] Vision model ${modelName} error:`, err);
      }
    }

    throw lastErr;
  }

  public async translateStructuredJson(
    prompt: string,
    customApiKey?: string
  ): Promise<RawVisionResponse | null> {
    const ai = this.createClient(customApiKey);
    if (!ai) return null;

    for (const modelName of GEMINI_VISION_MODELS) {
      try {
        const response = await retryWithBackoff(
          () =>
            withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: prompt,
                config: {
                  systemInstruction: 'Translate agricultural medical JSON faithfully and concisely.',
                  responseMimeType: 'application/json',
                  seed: 42,
                  ...(modelName.startsWith('gemini-4')
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                },
              }),
              AI_LIMITS.TRANSLATION_TIMEOUT_MS,
              `Gemini translation (${modelName})`
            ),
          { maxAttempts: 2, baseDelayMs: 250 }
        );

        const text = response.text;
        if (text && text.trim()) {
          const meta = response.usageMetadata;
          return {
            rawText: text,
            provider: 'gemini',
            model: modelName,
            usage: buildTokenUsage(
              modelName,
              meta?.promptTokenCount || 0,
              meta?.candidatesTokenCount || 0,
              meta?.totalTokenCount
            ),
          };
        }
      } catch (err) {
        console.warn(`[GeminiAiProvider] Translation model ${modelName} error:`, err);
      }
    }

    return null;
  }

  public async synthesizeSpeech(
    text: string,
    language = 'en',
    voiceName?: string,
    customApiKey?: string
  ): Promise<SpeechSynthesisOutput | null> {
    const ttsAi = this.createTtsClient(customApiKey);
    if (!ttsAi) return null;

    const clippedText = text.trim().slice(0, AI_LIMITS.MAX_TTS_CHARS);
    const baseLang = (language || 'en').toLowerCase().split('-')[0];
    const chosenVoice =
      voiceName || (baseLang === 'ur' || baseLang === 'hi' || baseLang === 'bn' ? 'Kore' : 'Aoede');

    for (const model of GEMINI_TTS_MODELS) {
      try {
        const response = await retryWithBackoff(
          () =>
            withTimeout(
              ttsAi.models.generateContent({
                model,
                contents: [
                  {
                    role: 'user',
                    parts: [{ text: clippedText }],
                  },
                ],
                config: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: chosenVoice as any },
                    },
                  },
                },
              }),
              AI_LIMITS.TTS_TIMEOUT_MS,
              `Gemini TTS (${model})`
            ),
          { maxAttempts: 2, baseDelayMs: 300 }
        );

        const part = response.candidates?.[0]?.content?.parts?.[0];
        const audioBase64 = part?.inlineData?.data;
        const mimeType = part?.inlineData?.mimeType || 'audio/wav';

        if (audioBase64) {
          return {
            audioBase64,
            mimeType,
            provider: 'gemini',
            model,
          };
        }
      } catch (err) {
        console.warn(`[GeminiAiProvider] Studio TTS model ${model} error:`, err);
      }
    }

    return null;
  }
}

export const geminiAiProvider = new GeminiAiProvider();
