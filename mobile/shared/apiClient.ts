// ─────────────────────────────────────────────────────────────────────────────
// src/shared/services/apiClient.ts
// Typed client for backend modular monolith with shared cross-platform auth
// ─────────────────────────────────────────────────────────────────────────────

import { auth } from '../utils/firebase';
import { apiUrl } from '../lib/config';
import { localStorage } from '../lib/kv';

export type DiagnosticResultDto = any;
export type FarmerProfileDto = any;
export type FarmerOverviewStats = any;
export type UserAccountDto = any;
export type RegisterFarmerDto = any;

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: any;
}

class ApiClient {
  private async getAuthToken(): Promise<string | null> {
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        return await currentUser.getIdToken();
      }
    } catch (e) {
      console.warn('[ApiClient] Failed to get auth token:', e);
    }
    return null;
  }

  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const token = await this.getAuthToken();
    const currentUser = auth.currentUser;
    const fallbackUid = localStorage.getItem('fd_farmer_id_v1');
    const uid = currentUser?.uid || fallbackUid || 'guest_farmer';
    const openRouterKey = localStorage.getItem('fd_openrouter_api_key');
    const openRouterModel = localStorage.getItem('fd_openrouter_model');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-client-platform': 'android',
      'x-user-uid': uid,
      ...(openRouterKey ? { 'x-openrouter-api-key': openRouterKey } : {}),
      ...(openRouterModel ? { 'x-openrouter-model': openRouterModel } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers as Record<string, string>),
    };

    const res = await fetch(apiUrl(endpoint), {
      ...options,
      headers,
    });

    const body: ApiResponse<T> = await res.json();
    if (!res.ok || !body.success) {
      throw new Error(body.error?.message || `Request failed with status ${res.status}`);
    }

    return body.data as T;
  }

  public auth = {
    syncUser: async (data: { uid: string; email?: string; phone?: string; displayName?: string; photoUrl?: string }): Promise<UserAccountDto> => {
      return this.request<UserAccountDto>('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({ ...data, platform: 'web' }),
      });
    },
    sendEmailOtp: async (email: string, farmerName?: string): Promise<{ success: boolean; message: string; otp?: string; previewUrl?: string | false; isCustomSmtp?: boolean }> => {
      return this.request<{ success: boolean; message: string; otp?: string; previewUrl?: string | false; isCustomSmtp?: boolean }>('/api/auth/send-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email, farmerName }),
      });
    },
    register: async (data: RegisterFarmerDto): Promise<UserAccountDto> => {
      return this.request<UserAccountDto>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    login: async (email: string, password?: string): Promise<UserAccountDto> => {
      return this.request<UserAccountDto>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },
  };

  public diagnostics = {
    scan: async (
      imageBase64: string,
      cropName = '',
      language = 'en',
      province?: string,
      district?: string,
      openRouterApiKey?: string,
      openRouterModel?: string
    ): Promise<DiagnosticResultDto> => {
      return this.request<DiagnosticResultDto>('/api/diagnostics/scan', {
        method: 'POST',
        headers: {
          'x-app-language': language,
        },
        body: JSON.stringify({
          imageBase64,
          cropName,
          language,
          province,
          district,
          openRouterApiKey,
          openRouterModel,
        }),
      });
    },
    getHistory: async (limit = 20): Promise<DiagnosticResultDto[]> => {
      return this.request<DiagnosticResultDto[]>(`/api/diagnostics/history?limit=${limit}`);
    },
    deleteScan: async (scanCode: string): Promise<boolean> => {
      await this.request(`/api/diagnostics/history/${scanCode}`, { method: 'DELETE' });
      return true;
    },
    clearHistory: async (): Promise<boolean> => {
      await this.request('/api/diagnostics/history', { method: 'DELETE' });
      return true;
    },
    synthesizeSpeech: async (
      text: string,
      language = 'ur',
      voiceName?: string
    ): Promise<{ audioBase64: string; mimeType: string }> => {
      return this.request<{ audioBase64: string; mimeType: string }>('/api/diagnostics/tts', {
        method: 'POST',
        headers: {
          'x-app-language': language,
        },
        body: JSON.stringify({ text, language, voiceName }),
      });
    },
  };

  public farmers = {
    getProfile: async (uid: string): Promise<FarmerProfileDto & { stats?: FarmerOverviewStats }> => {
      return this.request<FarmerProfileDto & { stats?: FarmerOverviewStats }>(`/api/farmers/profile/${uid}`);
    },
    updateProfile: async (uid: string, data: any): Promise<FarmerProfileDto> => {
      return this.request<FarmerProfileDto>(`/api/farmers/profile/${uid}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
  };

}

export const apiClient = new ApiClient();
