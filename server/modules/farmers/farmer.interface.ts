// ─────────────────────────────────────────────────────────────────────────────
// server/modules/farmers/farmer.interface.ts
// Farmer Module Defined Interface & Data Transfer Contracts
// ─────────────────────────────────────────────────────────────────────────────

export interface FarmerProfileDto {
  userId: string;
  fullName: string;
  phoneNumber: string;
  email?: string | null;
  profilePhotoUrl?: string | null;
  province: string;
  division?: string | null;
  district?: string | null;
  tehsil?: string | null;
  village?: string | null;
  landSizeAcres?: string | null;
  preferredLanguage?: string | null;
  primaryCrops?: string[] | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface UpdateFarmerProfileDto {
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  profilePhotoUrl?: string;
  province?: string;
  division?: string;
  district?: string;
  tehsil?: string;
  village?: string;
  landSizeAcres?: string;
  preferredLanguage?: string;
  primaryCrops?: string[];
}

export interface FarmerOverviewStats {
  totalScans: number;
}

export interface IFarmerModule {
  getProfile(userId: string): Promise<FarmerProfileDto>;
  upsertProfile(userId: string, data: UpdateFarmerProfileDto): Promise<FarmerProfileDto>;
  getStats(userId: string): Promise<FarmerOverviewStats>;
}
