// ─────────────────────────────────────────────────────────────────────────────
// server/modules/farmers/farmer.interface.ts
// Farmer Module Defined Interface & Data Transfer Contracts
// Separates Farmer Residence Profile from Multi-Farm & FarmLocation Records
// ─────────────────────────────────────────────────────────────────────────────

import type { AdminHierarchyNode } from '../../../src/db/schema';

export interface FarmLocationDto {
  id?: number;
  countryCode: string;
  primaryAreaId?: number | null;
  adminHierarchy: AdminHierarchyNode[];
  localityLabel?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  boundaryGeoJson?: Record<string, any> | null;
  locationSource: 'device_gps' | 'manual_selection' | 'geocoding_suggestion' | 'unavailable';
  confirmedByUser: boolean;
}

export interface FarmDto {
  id: number;
  farmCode: string;
  farmerId: string;
  name: string;
  sizeValue?: string | null;
  sizeUnit: 'hectares' | 'acres' | 'mu' | string;
  crops: string[];
  notes?: string | null;
  isPrimary: boolean;
  location: FarmLocationDto | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface UpsertFarmDto {
  name: string;
  sizeValue?: string;
  sizeUnit?: string;
  crops?: string[];
  notes?: string;
  isPrimary?: boolean;
  location?: {
    countryCode: string;
    primaryAreaId?: number | null;
    adminHierarchy?: AdminHierarchyNode[];
    localityLabel?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    boundaryGeoJson?: Record<string, any> | null;
    locationSource?: 'device_gps' | 'manual_selection' | 'geocoding_suggestion' | 'unavailable';
    confirmedByUser?: boolean;
  } | null;
}

export interface FarmerProfileDto {
  userId: string;
  fullName: string;
  phoneNumber: string;
  email?: string | null;
  profilePhotoUrl?: string | null;
  // Universal residence/profile location (separate from farms)
  countryCode?: string | null;
  residenceAreaId?: number | null;
  residenceAdminHierarchy?: AdminHierarchyNode[];
  residenceLabel?: string | null;
  residenceLat?: number | null;
  residenceLng?: number | null;
  locationSkipped?: boolean;
  // Legacy Pakistan fields retained nullable for backward compatibility
  province?: string | null;
  division?: string | null;
  district?: string | null;
  tehsil?: string | null;
  village?: string | null;
  landSizeAcres?: string | null;
  preferredLanguage?: string | null;
  ttsEnabled?: boolean;
  notificationsEnabled?: boolean;
  primaryCrops?: string[] | null;
  farms?: FarmDto[];
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface UpdateFarmerProfileDto {
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  profilePhotoUrl?: string;
  countryCode?: string | null;
  residenceAreaId?: number | null;
  residenceAdminHierarchy?: AdminHierarchyNode[];
  residenceLabel?: string | null;
  residenceLat?: number | null;
  residenceLng?: number | null;
  locationSkipped?: boolean;
  province?: string | null;
  division?: string | null;
  district?: string | null;
  tehsil?: string | null;
  village?: string | null;
  landSizeAcres?: string | null;
  preferredLanguage?: string;
  ttsEnabled?: boolean;
  notificationsEnabled?: boolean;
  primaryCrops?: string[];
}

export interface FarmerOverviewStats {
  totalScans: number;
  totalFarms: number;
}

export interface IFarmerModule {
  getProfile(userId: string): Promise<FarmerProfileDto>;
  upsertProfile(userId: string, data: UpdateFarmerProfileDto): Promise<FarmerProfileDto>;
  listFarms(userId: string): Promise<FarmDto[]>;
  createFarm(userId: string, dto: UpsertFarmDto): Promise<FarmDto>;
  updateFarm(userId: string, farmId: number, dto: Partial<UpsertFarmDto>): Promise<FarmDto>;
  deleteFarm(userId: string, farmId: number): Promise<boolean>;
  getStats(userId: string): Promise<FarmerOverviewStats>;
}
