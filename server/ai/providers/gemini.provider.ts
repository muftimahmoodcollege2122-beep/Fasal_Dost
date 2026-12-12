// ─────────────────────────────────────────────────────────────────────────────
// server/ai/providers/gemini.provider.ts
// Specialized Google Gemini Vision & Studio TTS Adapter
// ─────────────────────────────────────────────────────────────────────────────

import { GoogleGenAI } from '@google/genai';
import { config } from '../../core/config';
import type { RawVisionResponse, SpeechSynthesisOutput } from '../ai.types';

export const GEMINI_VISION_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
] as const;

export const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash',
] as const;

export class GeminiAiProvider {
  public createClient(customApiKey?: string): GoogleGenAI | null {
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

  public async analyzeCropImage(
    cleanBase64: string,
    mimeType: string,
    prompt: string,
    customApiKey?: string
  ): Promise<RawVisionResponse | null> {
    const ai = this.createClient(customApiKey);
    if (!ai) return null;

    for (const modelName of GEMINI_VISION_MODELS) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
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
          config: {
            responseMimeType: 'application/json',
          },
        });

        const text = response.text;
        if (text && text.trim()) {
          return {
            rawText: text,
            provider: 'gemini',
            model: modelName,
          };
        }
      } catch (err) {
        console.warn(`[GeminiAiProvider] Vision model ${modelName} error:`, err);
      }
    }

    return null;
  }

  public async synthesizeSpeech(
    text: string,
    language = 'ur',
    voiceName?: string,
    customApiKey?: string
  ): Promise<SpeechSynthesisOutput | null> {
    const ai = this.createClient(customApiKey);
    if (!ai) return null;

    const chosenVoice = voiceName || (language === 'ur' || language === 'hi' ? 'Kore' : 'Aoede');

    for (const model of GEMINI_TTS_MODELS) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [{ text: text.trim() }],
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
        });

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
