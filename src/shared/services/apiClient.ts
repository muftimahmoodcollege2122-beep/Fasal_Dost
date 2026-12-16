// ─────────────────────────────────────────────────────────────────────────────
// src/shared/services/apiClient.ts
// Typed client for backend modular monolith with global geography, geocoding,
// multi-farm management, and image-location diagnostics APIs
// ─────────────────────────────────────────────────────────────────────────────

import { auth } from '../../utils/firebase';
import type {
  DiagnosticResultDto,
  ScanLocationInputDto,
} from '../../../server/modules/diagnostics/diagnostics.interface';
import type {
  FarmerOverviewStats,
  FarmerProfileDto,
  FarmDto,
  UpsertFarmDto,
} from '../../../server/modules/farmers/farmer.interface';
import type { UserAccountDto, RegisterFarmerDto } from '../../../server/modules/auth/auth.interface';
import type { CountryAdminLevelSpec } from '../../db/schema';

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

export interface CountryItem {
  alpha2: string;
  alpha3: string;
  numericCode: string;
  officialNameEn: string;
  commonNameEn: string;
  localName: string;
  nativeScript?: string | null;
  region?: string | null;
  subregion?: string | null;
  defaultLanguages?: string[];
  adminHierarchySchema?: CountryAdminLevelSpec[];
  centroidLat?: string | null;
  centroidLng?: string | null;
  boundingBox?: [number, number, number, number] | null;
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
    const fallbackUid = typeof window !== 'undefined' ? localStorage.getItem('fd_farmer_id_v1') : null;
    const uid = currentUser?.uid || fallbackUid || 'guest_farmer';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-client-platform': 'web',
      'x-user-uid': uid,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers as Record<string, string>),
    };

    const res = await fetch(endpoint, {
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
    syncUser: async (data: {
      uid: string;
      email?: string;
      phone?: string;
      displayName?: string;
      photoUrl?: string;
    }): Promise<UserAccountDto> => {
      return this.request<UserAccountDto>('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({ ...data, platform: 'web' }),
      });
    },
    sendEmailOtp: async (
      email: string,
      farmerName?: string
    ): Promise<{
      success: boolean;
      message: string;
      otp?: string;
      previewUrl?: string | false;
      isCustomSmtp?: boolean;
    }> => {
      return this.request('/api/auth/send-email-otp', {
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

  public geography = {
    listCountries: async (q?: string): Promise<CountryItem[]> => {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      return this.request<CountryItem[]>(`/api/geography/countries${qs}`);
    },
    suggestCountry: async (timezone?: string, locale?: string) => {
      const params = new URLSearchParams();
      if (timezone) params.set('timezone', timezone);
      if (locale) params.set('locale', locale);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return this.request<{
        suggestedCountryCode: string | null;
        country: CountryItem | null;
        suggestionSource: string;
      }>(`/api/geography/suggest-country${qs}`);
    },
  };

  public diagnostics = {
    scan: async (
      imageBase64: string,
      cropName = '',
      language = 'en',
      options?: {
        farmId?: number | null;
        location?: ScanLocationInputDto;
      }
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
          farmId: options?.farmId ?? undefined,
          location: options?.location ?? undefined,
        }),
      });
    },
    getHistory: async (limit = 20): Promise<DiagnosticResultDto[]> => {
      return this.request<DiagnosticResultDto[]>(`/api/diagnostics/history?limit=${limit}`);
    },
    translate: async (
      result: DiagnosticResultDto | Record<string, any>,
      language: string
    ): Promise<DiagnosticResultDto> => {
      return this.request<DiagnosticResultDto>('/api/diagnostics/translate', {
        method: 'POST',
        headers: {
          'x-app-language': language,
        },
        body: JSON.stringify({
          result,
          targetLanguage: language,
        }),
      });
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
      language = 'en',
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
      return this.request<FarmerProfileDto & { stats?: FarmerOverviewStats }>(
        `/api/farmers/profile/${uid}`
      );
    },
    updateProfile: async (uid: string, data: any): Promise<FarmerProfileDto> => {
      return this.request<FarmerProfileDto>(`/api/farmers/profile/${uid}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    listFarms: async (): Promise<FarmDto[]> => {
      return this.request<FarmDto[]>('/api/farmers/farms');
    },
    createFarm: async (dto: UpsertFarmDto): Promise<FarmDto> => {
      return this.request<FarmDto>('/api/farmers/farms', {
        method: 'POST',
        body: JSON.stringify(dto),
      });
    },
    updateFarm: async (farmId: number, dto: Partial<UpsertFarmDto>): Promise<FarmDto> => {
      return this.request<FarmDto>(`/api/farmers/farms/${farmId}`, {
        method: 'PUT',
        body: JSON.stringify(dto),
      });
    },
    deleteFarm: async (farmId: number): Promise<{ deleted: boolean; farmId: number }> => {
      return this.request<{ deleted: boolean; farmId: number }>(`/api/farmers/farms/${farmId}`, {
        method: 'DELETE',
      });
    },
  };

}

export const apiClient = new ApiClient();
