// ─────────────────────────────────────────────────────────────────────────────
// mobile/utils/store.ts
// Central state & database-backed Data Layer for FasalDost Mobile (Android/iOS)
// Mirrors src/utils/store.ts identically
// ─────────────────────────────────────────────────────────────────────────────

import { Language, normalizeLanguage } from './i18n';
import { mobileApi, getMobileUserUid, setMobileUserUid } from './api';

interface ImageStore {
  uri: string | null;
  base64: string | null;
}

const _image: ImageStore = { uri: null, base64: null };

export const setImage = (uri: string | null, base64: string | null) => {
  _image.uri = uri || null;
  _image.base64 = base64 || null;
};

export const getImage = () => ({
  uri: _image.uri,
  base64: _image.base64,
});

export const clearImage = () => {
  _image.uri = null;
  _image.base64 = null;
};

let _lang: Language = 'en';
export const setLang = (lang: Language) => {
  const norm = normalizeLanguage(lang);
  _lang = norm;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('fd_lang', norm);
    }
  } catch {}
};

export const getLang = (): Language => {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('fd_lang');
      if (saved) {
        const norm = normalizeLanguage(saved);
        _lang = norm;
        return norm;
      }
    }
  } catch {}
  return _lang;
};

export type ThemeMode = 'light' | 'dark';
let _themeMode: ThemeMode = 'light';

export const setThemeMode = (mode: ThemeMode) => {
  _themeMode = mode === 'dark' ? 'dark' : 'light';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('fd_theme_mode', _themeMode);
    }
  } catch {}
};

export const getThemeMode = (): ThemeMode => {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('fd_theme_mode');
      if (saved === 'dark' || saved === 'light') {
        _themeMode = saved;
        return saved;
      }
    }
  } catch {}
  return _themeMode;
};

export const getFarmerUniqueId = async (): Promise<string> => {
  return getMobileUserUid();
};

export const setFarmerUniqueId = (uid: string) => {
  setMobileUserUid(uid);
};

let _registeredEmail = '';
export const setRegisteredEmail = (email: string) => {
  _registeredEmail = email;
};
export const getRegisteredEmail = (): string => _registeredEmail;

export interface FarmerProfile {
  name: string;
  phone: string;
  email?: string;
  profilePhotoUrl?: string;
  countryCode?: string | null;
  residenceLabel?: string | null;
  locationSkipped?: boolean;
  preferredLanguage?: Language;
  province?: string;
  division?: string;
  district?: string;
  tehsil?: string;
  village?: string;
  landSize?: string;
  crops?: string[];
  savedAt?: string;
}

let _profileCache: FarmerProfile | null = null;

export const saveFarmerProfile = async (profile: FarmerProfile): Promise<boolean> => {
  _profileCache = profile;
  if (profile.email) _registeredEmail = profile.email;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('fd_farmer_profile_cache_v1', JSON.stringify(profile));
    }
  } catch {}

  try {
    const uid = await getFarmerUniqueId();
    await mobileApi.farmers.updateProfile(uid, {
      fullName: profile.name,
      phoneNumber: profile.phone,
      email: profile.email,
      profilePhotoUrl: profile.profilePhotoUrl,
      countryCode: profile.countryCode ?? null,
      residenceLabel: profile.residenceLabel ?? null,
      locationSkipped: Boolean(profile.locationSkipped),
      preferredLanguage: profile.preferredLanguage || getLang(),
      province: profile.province ?? null,
      division: profile.division ?? null,
      district: profile.district ?? null,
      tehsil: profile.tehsil ?? null,
      village: profile.village ?? null,
      landSizeAcres: profile.landSize ?? null,
      primaryCrops: profile.crops || [],
    });
    return true;
  } catch (e) {
    console.warn('[MobileStore] saveFarmerProfile remote sync warning:', e);
    return true;
  }
};

export const getFarmerProfile = async (): Promise<FarmerProfile | null> => {
  try {
    if (!_profileCache && typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('fd_farmer_profile_cache_v1');
      if (stored) _profileCache = JSON.parse(stored);
    }
  } catch {}

  try {
    const uid = await getFarmerUniqueId();
    const res = await mobileApi.farmers.getProfile(uid);
    if (!res || !res.fullName) return _profileCache;
    const profile: FarmerProfile = {
      name: res.fullName,
      phone: res.phoneNumber || '',
      email: res.email || _registeredEmail || '',
      profilePhotoUrl: res.profilePhotoUrl || '',
      countryCode: res.countryCode ?? _profileCache?.countryCode ?? null,
      residenceLabel: res.residenceLabel ?? _profileCache?.residenceLabel ?? null,
      locationSkipped: Boolean(res.locationSkipped),
      preferredLanguage: res.preferredLanguage ? normalizeLanguage(res.preferredLanguage) : getLang(),
      province: res.province || '',
      division: res.division || '',
      district: res.district || '',
      tehsil: res.tehsil || '',
      village: res.village || '',
      landSize: res.landSizeAcres || '',
      crops: res.primaryCrops || [],
      savedAt: res.updatedAt ? new Date(res.updatedAt).toISOString() : undefined,
    };
    _profileCache = profile;
    if (profile.email) _registeredEmail = profile.email;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fd_farmer_profile_cache_v1', JSON.stringify(profile));
      }
    } catch {}
    return profile;
  } catch {
    return _profileCache;
  }
};

export const isProfileComplete = async (): Promise<boolean> => {
  const p = await getFarmerProfile();
  return !!(p && p.name && p.name.trim());
};

export interface DiseaseInfo {
  disease_name_en: string;
  disease_name_ur?: string;
  disease_name_localized?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence?: number;
  description_en?: string;
  description_ur?: string;
  description_localized?: string;
  symptoms_en?: string[];
  symptoms_ur?: string[];
  symptoms_localized?: string[];
  treatment_en?: string[];
  treatment_ur?: string[];
  treatment_localized?: string[];
  urgency_en?: string;
  urgency_ur?: string;
  urgency_localized?: string;
}

export interface DetectionResult {
  scanCode?: string;
  is_valid_plant?: boolean;
  is_image_clear?: boolean;
  rejection_code?: 'UNCLEAR_IMAGE' | 'NON_PLANT_IMAGE' | 'NONE';
  rejection_reason_en?: string;
  rejection_reason_ur?: string;
  rejection_reason_localized?: string;
  image_quality?: string;
  crop_detected_en?: string;
  crop_detected_ur?: string;
  crop_detected_localized?: string;
  overall_confidence?: number;
  is_healthy?: boolean;
  diseases?: DiseaseInfo[];
  prevention_en?: string;
  prevention_ur?: string;
  prevention_localized?: string;
  language?: string;
}

export interface HistoryItem {
  id: string;
  date: string;
  imageUri: string | null;
  cropName: string;
  result: DetectionResult;
}

export const getHistory = async (): Promise<HistoryItem[]> => {
  try {
    const raw = await mobileApi.diagnostics.getHistory(50);
    return raw.map((item) => ({
      id: item.scanCode || `scan_${Math.random()}`,
      date: item.createdAt || new Date().toISOString(),
      imageUri: null,
      cropName: item.crop_detected_en || '',
      result: {
        scanCode: item.scanCode,
        image_quality: item.image_quality,
        crop_detected_en: item.crop_detected_en,
        crop_detected_ur: item.crop_detected_ur,
        crop_detected_localized: item.crop_detected_localized,
        overall_confidence: item.overall_confidence,
        is_healthy: item.is_healthy,
        prevention_en: item.prevention_en,
        prevention_ur: item.prevention_ur,
        prevention_localized: item.prevention_localized,
        language: item.language || 'en',
        diseases: (item.diseases || []).map((d: any) => ({
          disease_name_en: d.disease_name_en,
          disease_name_ur: d.disease_name_ur,
          disease_name_localized: d.disease_name_localized,
          severity: d.severity,
          confidence: d.confidence,
          description_en: d.description_en,
          description_ur: d.description_ur,
          description_localized: d.description_localized,
          symptoms_en: d.symptoms_en,
          symptoms_ur: d.symptoms_ur,
          symptoms_localized: d.symptoms_localized,
          treatment_en: d.treatment_en,
          treatment_ur: d.treatment_ur,
          treatment_localized: d.treatment_localized,
          urgency_en: d.urgency_en,
          urgency_ur: d.urgency_ur,
          urgency_localized: d.urgency_localized,
        })),
      },
    }));
  } catch (e) {
    console.warn('[MobileStore] getHistory database warning:', e);
    return [];
  }
};

export const clearHistory = async (): Promise<boolean> => {
  try {
    return await mobileApi.diagnostics.clearHistory();
  } catch {
    return false;
  }
};

export const deleteHistoryItem = async (id: string): Promise<boolean> => {
  try {
    return await mobileApi.diagnostics.deleteScan(id);
  } catch {
    return false;
  }
};
