// ─────────────────────────────────────────────────────────────────────────────
// src/utils/store.ts
// Central state and Database-backed Data Layer for FasalDost (Web edition)
// ─────────────────────────────────────────────────────────────────────────────

import { Language } from './i18n';
import { apiClient } from '../shared/services/apiClient';
import { auth } from './firebase';

// ── In-Memory Image Store ────────────────────────────────────────────────────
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

// ── Language ─────────────────────────────────────────────────────────────────
let _lang: Language = 'en';
export const setLang = (lang: Language) => {
  _lang = lang;
  try {
    localStorage.setItem('fd_lang', lang);
  } catch {}
};
export const getLang = (): Language => {
  try {
    const saved = localStorage.getItem('fd_lang') as Language;
    if (saved && ['en', 'ur', 'zh', 'hi', 'es', 'ar'].includes(saved)) {
      return saved;
    }
  } catch {}
  return 'en';
};

// ── Farmer Unique ID ─────────────────────────────────────────────────────────
const FARMER_ID_KEY = 'fd_farmer_id_v1';

export const getFarmerUniqueId = async (): Promise<string> => {
  const currentAuth = auth.currentUser;
  if (currentAuth?.uid) {
    return currentAuth.uid;
  }

  try {
    let id = localStorage.getItem(FARMER_ID_KEY);
    if (!id) {
      id = `farmer_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem(FARMER_ID_KEY, id);
    }
    return id;
  } catch {
    return `farmer_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
};

// ── Farmer Profile (PostgreSQL Database Backed with Local Cache) ─────────────
const FARMER_PROFILE_CACHE_KEY = 'fd_farmer_profile_cache_v1';

export interface FarmerProfile {
  name: string;
  phone: string;
  email?: string;
  profilePhotoUrl?: string;
  province: string;
  division?: string;
  district?: string;
  tehsil?: string;
  village?: string;
  landSize?: string;
  crops?: string[];
  savedAt?: string;
}

export const saveFarmerProfile = async (profile: FarmerProfile): Promise<boolean> => {
  try {
    localStorage.setItem(FARMER_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {}

  try {
    const uid = await getFarmerUniqueId();
    await apiClient.farmers.updateProfile(uid, {
      fullName: profile.name,
      phoneNumber: profile.phone,
      email: profile.email,
      profilePhotoUrl: profile.profilePhotoUrl,
      province: profile.province,
      division: profile.division,
      district: profile.district,
      tehsil: profile.tehsil,
      village: profile.village,
      landSizeAcres: profile.landSize,
      primaryCrops: profile.crops,
    });
    return true;
  } catch (e) {
    console.warn('[Store] saveFarmerProfile remote sync warning:', e);
    return true;
  }
};

export const getFarmerProfile = async (): Promise<FarmerProfile | null> => {
  let cached: FarmerProfile | null = null;
  try {
    const stored = localStorage.getItem(FARMER_PROFILE_CACHE_KEY);
    if (stored) {
      cached = JSON.parse(stored);
    }
  } catch {}

  try {
    const uid = await getFarmerUniqueId();
    const res = await apiClient.farmers.getProfile(uid);
    if (!res || !res.fullName) return cached;
    const profile: FarmerProfile = {
      name: res.fullName,
      phone: res.phoneNumber || '',
      email: res.email || '',
      profilePhotoUrl: res.profilePhotoUrl || '',
      province: res.province || '',
      division: res.division || '',
      district: res.district || '',
      tehsil: res.tehsil || '',
      village: res.village || '',
      landSize: res.landSizeAcres || '',
      crops: res.primaryCrops || [],
      savedAt: res.updatedAt ? new Date(res.updatedAt).toISOString() : undefined,
    };
    try {
      localStorage.setItem(FARMER_PROFILE_CACHE_KEY, JSON.stringify(profile));
    } catch {}
    return profile;
  } catch (e) {
    return cached;
  }
};

export const isProfileComplete = async (): Promise<boolean> => {
  const p = await getFarmerProfile();
  return !!(p && p.name && p.name.trim() && p.province && p.province.trim());
};

// ── Scan History (PostgreSQL Database Backed) ────────────────────────────────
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

export const saveToHistory = async ({
  imageUri: _imageUri,
  cropName: _cropName,
  result: _result,
}: {
  imageUri: string | null;
  cropName: string;
  result: DetectionResult;
}): Promise<boolean> => {
  // Scans are automatically saved into the PostgreSQL diagnostic_scans table during /api/diagnostics/scan
  return true;
};

export const getHistory = async (): Promise<HistoryItem[]> => {
  try {
    const raw = await apiClient.diagnostics.getHistory(50);
    return raw.map((item) => ({
      id: item.scanCode || `scan_${Math.random()}`,
      date: item.createdAt || new Date().toISOString(),
      imageUri: null,
      cropName: item.crop_detected_en || '',
      result: {
        image_quality: item.image_quality,
        crop_detected_en: item.crop_detected_en,
        overall_confidence: item.overall_confidence,
        is_healthy: item.is_healthy,
        prevention_en: item.prevention_en,
        diseases: (item.diseases || []).map((d) => ({
          disease_name_en: d.disease_name_en,
          severity: d.severity,
          confidence: d.confidence,
          description_en: d.description_en,
          symptoms_en: d.symptoms_en,
          treatment_en: d.treatment_en,
          urgency_en: d.urgency_en,
        })),
      },
    }));
  } catch (e) {
    console.warn('[Store] getHistory database warning:', e);
    return [];
  }
};

export const clearHistory = async (): Promise<boolean> => {
  try {
    return await apiClient.diagnostics.clearHistory();
  } catch (e) {
    console.warn('[Store] clearHistory database warning:', e);
    return false;
  }
};

export const deleteHistoryItem = async (id: string): Promise<boolean> => {
  try {
    return await apiClient.diagnostics.deleteScan(id);
  } catch (e) {
    console.warn('[Store] deleteHistoryItem database warning:', e);
    return false;
  }
};
