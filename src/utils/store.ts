// ─────────────────────────────────────────────────────────────────────────────
// src/utils/store.ts
// Central state & Database-backed Data Layer for FasalDost (Global Edition)
// ─────────────────────────────────────────────────────────────────────────────

import { Language, normalizeLanguage } from './i18n';
import { apiClient } from '../shared/services/apiClient';
import { auth } from './firebase';
import type { ExtractedExifMetadata } from '../../shared/exif';
import type { AdminHierarchyNode } from '../db/schema';
import type { FarmDto, UpsertFarmDto } from '../../server/modules/farmers/farmer.interface';
import type { ImageLocationRecordDto, ScanLocationInputDto } from '../../server/modules/diagnostics/diagnostics.interface';

// ── In-Memory Image + EXIF Store ─────────────────────────────────────────────
interface ImageStore {
  uri: string | null;
  base64: string | null;
  exif: ExtractedExifMetadata | null;
}

const _image: ImageStore = { uri: null, base64: null, exif: null };

export const setImage = (
  uri: string | null,
  base64: string | null,
  exif: ExtractedExifMetadata | null = null
) => {
  _image.uri = uri || null;
  _image.base64 = base64 || null;
  _image.exif = exif || null;
};

export const getImage = () => ({
  uri: _image.uri,
  base64: _image.base64,
  exif: _image.exif,
});

export const clearImage = () => {
  _image.uri = null;
  _image.base64 = null;
  _image.exif = null;
};

// ── Language & Preferences ───────────────────────────────────────────────────
export const setLang = (lang: Language) => {
  try {
    localStorage.setItem('fd_lang', normalizeLanguage(lang));
  } catch {}
};

export const getLang = (): Language => {
  try {
    const saved = localStorage.getItem('fd_lang');
    if (saved) {
      return normalizeLanguage(saved);
    }
  } catch {}
  return 'en';
};

export type ThemeMode = 'light' | 'dark';

export const getThemeMode = (): ThemeMode => {
  try {
    const saved = localStorage.getItem('fd_theme_mode');
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {}
  return 'light';
};

export const setThemeMode = (mode: ThemeMode) => {
  try {
    localStorage.setItem('fd_theme_mode', mode);
  } catch {}
};

export const setVoiceTtsEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem('fd_tts_enabled', String(enabled));
  } catch {}
};

export const getVoiceTtsEnabled = (): boolean => {
  try {
    const val = localStorage.getItem('fd_tts_enabled');
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
};

export const setNotificationsEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem('fd_notifications_enabled', String(enabled));
  } catch {}
};

export const getNotificationsEnabled = (): boolean => {
  try {
    const val = localStorage.getItem('fd_notifications_enabled');
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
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

// ── Farmer Profile (Separate Residence from Farm Locations) ──────────────────
const FARMER_PROFILE_CACHE_KEY = 'fd_farmer_profile_cache_v2';
const FARMS_CACHE_KEY = 'fd_farmer_farms_cache_v1';

export interface FarmerProfile {
  name: string;
  phone: string;
  email?: string;
  profilePhotoUrl?: string;
  countryCode?: string | null;
  residenceAreaId?: number | null;
  residenceAdminHierarchy?: AdminHierarchyNode[];
  residenceLabel?: string | null;
  residenceLat?: number | null;
  residenceLng?: number | null;
  locationSkipped?: boolean;
  preferredLanguage?: Language;
  ttsEnabled?: boolean;
  notificationsEnabled?: boolean;
  // Legacy nullable fields retained for compatibility
  province?: string;
  division?: string;
  district?: string;
  tehsil?: string;
  village?: string;
  landSize?: string;
  crops?: string[];
  cnicNumber?: string;
  farms?: FarmDto[];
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
      countryCode: profile.countryCode ?? null,
      residenceAreaId: profile.residenceAreaId ?? null,
      residenceAdminHierarchy: profile.residenceAdminHierarchy ?? [],
      residenceLabel: profile.residenceLabel ?? null,
      residenceLat: profile.residenceLat ?? null,
      residenceLng: profile.residenceLng ?? null,
      locationSkipped: Boolean(profile.locationSkipped),
      preferredLanguage: profile.preferredLanguage || getLang(),
      ttsEnabled: profile.ttsEnabled ?? getVoiceTtsEnabled(),
      notificationsEnabled: profile.notificationsEnabled ?? getNotificationsEnabled(),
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
    if (!res) return cached;
    const profile: FarmerProfile = {
      name: res.fullName || cached?.name || '',
      phone: res.phoneNumber || cached?.phone || '',
      email: res.email || '',
      profilePhotoUrl: res.profilePhotoUrl || '',
      countryCode: res.countryCode ?? cached?.countryCode ?? null,
      residenceAreaId: res.residenceAreaId ?? null,
      residenceAdminHierarchy: res.residenceAdminHierarchy || [],
      residenceLabel: res.residenceLabel ?? null,
      residenceLat: res.residenceLat ?? null,
      residenceLng: res.residenceLng ?? null,
      locationSkipped: Boolean(res.locationSkipped),
      preferredLanguage: res.preferredLanguage ? normalizeLanguage(res.preferredLanguage) : getLang(),
      ttsEnabled: res.ttsEnabled ?? true,
      notificationsEnabled: res.notificationsEnabled ?? true,
      province: res.province || '',
      division: res.division || '',
      district: res.district || '',
      tehsil: res.tehsil || '',
      village: res.village || '',
      landSize: res.landSizeAcres || '',
      crops: res.primaryCrops || [],
      farms: res.farms || [],
      savedAt: res.updatedAt ? new Date(res.updatedAt).toISOString() : undefined,
    };
    try {
      localStorage.setItem(FARMER_PROFILE_CACHE_KEY, JSON.stringify(profile));
      if (Array.isArray(res.farms)) {
        localStorage.setItem(FARMS_CACHE_KEY, JSON.stringify(res.farms));
      }
    } catch {}
    return profile;
  } catch {
    return cached;
  }
};

/**
 * Location is ALWAYS optional — a profile is never considered incomplete
 * just because province/location was skipped.
 */
export const isProfileComplete = async (): Promise<boolean> => {
  const onboardingDone = localStorage.getItem('fd_onboarding_completed') === 'true';
  if (onboardingDone) return true;
  const p = await getFarmerProfile();
  return !!(p && (p.name?.trim() || p.countryCode || p.locationSkipped));
};

// ── Multi-Farm CRUD Helpers ──────────────────────────────────────────────────
export type { FarmDto, UpsertFarmDto };

export const getFarms = async (): Promise<FarmDto[]> => {
  try {
    const list = await apiClient.farmers.listFarms();
    try {
      localStorage.setItem(FARMS_CACHE_KEY, JSON.stringify(list));
    } catch {}
    return list;
  } catch {
    try {
      const cached = localStorage.getItem(FARMS_CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  }
};

export const createFarm = async (dto: UpsertFarmDto): Promise<FarmDto | null> => {
  try {
    return await apiClient.farmers.createFarm(dto);
  } catch (e) {
    console.warn('[Store] createFarm warning:', e);
    return null;
  }
};

export const updateFarm = async (
  farmId: number,
  dto: Partial<UpsertFarmDto>
): Promise<FarmDto | null> => {
  try {
    return await apiClient.farmers.updateFarm(farmId, dto);
  } catch (e) {
    console.warn('[Store] updateFarm warning:', e);
    return null;
  }
};

export const deleteFarm = async (farmId: number): Promise<boolean> => {
  try {
    const res = await apiClient.farmers.deleteFarm(farmId);
    return Boolean(res?.deleted);
  } catch {
    return false;
  }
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
  farmId?: number | null;
  location?: ImageLocationRecordDto;
}

export type { ScanLocationInputDto, ImageLocationRecordDto };

export interface HistoryItem {
  id: string;
  date: string;
  imageUri: string | null;
  cropName: string;
  result: DetectionResult;
}

export const saveToHistory = async (_payload: {
  imageUri: string | null;
  cropName: string;
  result: DetectionResult;
}): Promise<boolean> => {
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
        farmId: item.farmId ?? null,
        location: item.location,
        diseases: (item.diseases || []).map((d) => ({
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
    console.warn('[Store] getHistory database warning:', e);
    return [];
  }
};

export const clearHistory = async (): Promise<boolean> => {
  try {
    return await apiClient.diagnostics.clearHistory();
  } catch {
    return false;
  }
};

export const deleteHistoryItem = async (id: string): Promise<boolean> => {
  try {
    return await apiClient.diagnostics.deleteScan(id);
  } catch {
    return false;
  }
};

// ── Marketplace & Seller Verification ────────────────────────────────────────
const SELLER_VERIFIED_KEY = 'fd_seller_verified_v1';

export interface ProduceListing {
  id: string;
  sellerId?: string;
  farmerName: string;
  farmerPhone: string;
  countryCode?: string;
  province: string;
  district: string;
  tehsil?: string;
  village?: string;
  cropName: string;
  variety?: string;
  quantity: string;
  unit: string;
  price: string;
  quality?: string;
  harvestDate?: string;
  description?: string;
  images?: string[];
  imageBase64?: string;
  videos?: string[];
  sellerVerified?: boolean;
  status?: 'available' | 'reserved' | 'sold';
  createdAt?: string;
}

export const isSellerVerified = async (): Promise<boolean> => {
  try {
    return localStorage.getItem(SELLER_VERIFIED_KEY) === 'true';
  } catch {
    return false;
  }
};

export const verifyFarmerSeller = async (payload: {
  fullName: string;
  phoneNumber: string;
  email: string;
  profilePhotoDataUrl: string;
  cnicNumber: string;
  cnicFrontDataUrl: string;
  cnicBackDataUrl: string;
  countryCode?: string;
  province: string;
  district: string;
  tehsil?: string;
  village?: string;
  landSizeAcres?: string;
  declarationAccepted: boolean;
}): Promise<boolean> => {
  if (!payload.declarationAccepted) return false;
  try {
    const uid = await getFarmerUniqueId();
    await saveFarmerProfile({
      name: payload.fullName,
      phone: payload.phoneNumber,
      email: payload.email,
      countryCode: payload.countryCode || null,
      province: payload.province,
      district: payload.district,
      tehsil: payload.tehsil,
      village: payload.village,
      landSize: payload.landSizeAcres,
      cnicNumber: payload.cnicNumber,
    });
    localStorage.setItem(SELLER_VERIFIED_KEY, 'true');
    localStorage.setItem(`${SELLER_VERIFIED_KEY}_${uid}`, 'true');
    return true;
  } catch {
    return false;
  }
};

export const getListings = async (): Promise<ProduceListing[]> => {
  try {
    const rows = await apiClient.marketplace.getListings();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

export const createListing = async (
  listing: Omit<ProduceListing, 'id'>
): Promise<string | null> => {
  try {
    const sellerId = await getFarmerUniqueId();
    const created = await apiClient.marketplace.createListing({
      ...listing,
      sellerId,
    });
    return created?.id || null;
  } catch {
    return null;
  }
};
