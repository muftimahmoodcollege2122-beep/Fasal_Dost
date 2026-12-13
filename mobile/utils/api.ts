// ─────────────────────────────────────────────────────────────────────────────
// mobile/utils/api.ts
// Typed API Client for FasalDost Mobile Application (Android & iOS)
// Mirrors src/shared/services/apiClient.ts
// ─────────────────────────────────────────────────────────────────────────────

export const API_BASE_URL =
  typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://ais-dev-hexsq6a75nx3v7mukdbtq4-171051146732.asia-southeast1.run.app';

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

let activeUid = `farmer_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

export const getMobileUserUid = (): string => {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('fd_farmer_id_v1');
      if (saved) {
        activeUid = saved;
        return saved;
      }
      localStorage.setItem('fd_farmer_id_v1', activeUid);
    }
  } catch {}
  return activeUid;
};

export const setMobileUserUid = (uid: string) => {
  activeUid = uid;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('fd_farmer_id_v1', uid);
    }
  } catch {}
};

class MobileApiClient {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    const uid = getMobileUserUid();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-client-platform': 'mobile-expo',
      'x-user-uid': uid,
      ...(options?.headers as Record<string, string>),
    };

    const res = await fetch(url, {
      ...options,
      headers,
    });

    const body: ApiResponse<T> = await res.json();
    if (!res.ok || !body.success) {
      const err: any = new Error(body.error?.message || `Request failed with status ${res.status}`);
      err.code = body.error?.code;
      throw err;
    }

    return body.data as T;
  }

  public auth = {
    getMe: async (): Promise<any> => {
      return this.request('/api/auth/me');
    },
    syncUser: async (data: {
      uid: string;
      email?: string;
      phone?: string;
      displayName?: string;
      photoUrl?: string;
    }): Promise<any> => {
      return this.request('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({ ...data, platform: 'mobile-expo' }),
      });
    },
    sendEmailOtp: async (email: string, farmerName?: string): Promise<any> => {
      return this.request('/api/auth/send-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email, farmerName }),
      });
    },
    verifyEmailOtp: async (email: string, otp: string): Promise<any> => {
      return this.request('/api/auth/verify-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
    },
    register: async (data: {
      firstName: string;
      middleName?: string;
      lastName: string;
      email: string;
      phone: string;
      password: string;
      otp: string;
    }): Promise<any> => {
      return this.request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    login: async (email: string, password?: string): Promise<any> => {
      return this.request('/api/auth/login', {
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
      district?: string
    ): Promise<any> => {
      return this.request('/api/diagnostics/scan', {
        method: 'POST',
        headers: { 'x-app-language': language },
        body: JSON.stringify({ imageBase64, cropName, language, province, district }),
      });
    },
    translate: async (result: any, language: string): Promise<any> => {
      return this.request('/api/diagnostics/translate', {
        method: 'POST',
        headers: { 'x-app-language': language },
        body: JSON.stringify({ result, targetLanguage: language }),
      });
    },
    synthesizeSpeech: async (
      text: string,
      language = 'en',
      voiceName?: string
    ): Promise<{ audioBase64: string; mimeType: string }> => {
      return this.request('/api/diagnostics/tts', {
        method: 'POST',
        headers: { 'x-app-language': language },
        body: JSON.stringify({ text, language, voiceName }),
      });
    },
    getHistory: async (limit = 50): Promise<any[]> => {
      return this.request(`/api/diagnostics/history?limit=${limit}`);
    },
    deleteScan: async (scanCode: string): Promise<boolean> => {
      await this.request(`/api/diagnostics/history/${scanCode}`, { method: 'DELETE' });
      return true;
    },
    clearHistory: async (): Promise<boolean> => {
      await this.request('/api/diagnostics/history', { method: 'DELETE' });
      return true;
    },
    getCrops: async (): Promise<string[]> => {
      const res = await this.request<{ crops: string[] }>('/api/diagnostics/crops');
      return res.crops;
    },
  };

  public geography = {
    listCountries: async (q?: string): Promise<any[]> => {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      return this.request(`/api/geography/countries${qs}`);
    },
    suggestCountry: async (timezone?: string, locale?: string): Promise<any> => {
      const params = new URLSearchParams();
      if (timezone) params.set('timezone', timezone);
      if (locale) params.set('locale', locale);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return this.request(`/api/geography/suggest-country${qs}`);
    },
  };

  public farmers = {
    getProfile: async (uid?: string): Promise<any> => {
      const targetUid = uid || getMobileUserUid();
      return this.request(`/api/farmers/profile/${targetUid}`);
    },
    updateProfile: async (uid: string | undefined, data: any): Promise<any> => {
      const targetUid = uid || getMobileUserUid();
      return this.request(`/api/farmers/profile/${targetUid}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
  };
}

export const mobileApi = new MobileApiClient();
