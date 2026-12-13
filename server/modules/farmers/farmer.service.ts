// ─────────────────────────────────────────────────────────────────────────────
// server/modules/farmers/farmer.service.ts
// Farmer Profile, Residence Location, and Multi-Farm Management Service
// ─────────────────────────────────────────────────────────────────────────────

import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  diagnosticScans,
  farmerProfiles,
  farmLocations,
  farms,
  users,
} from '../../../src/db/schema.ts';
import { geographyService } from '../geography/geography.service';
import {
  FarmerOverviewStats,
  FarmerProfileDto,
  FarmDto,
  FarmLocationDto,
  IFarmerModule,
  UpdateFarmerProfileDto,
  UpsertFarmDto,
} from './farmer.interface';
import { AppError } from '../../core/types';

function mapFarmLocation(loc?: typeof farmLocations.$inferSelect | null): FarmLocationDto | null {
  if (!loc) return null;
  return {
    id: loc.id,
    countryCode: loc.countryCode,
    primaryAreaId: loc.primaryAreaId ?? null,
    adminHierarchy: loc.adminHierarchy || [],
    localityLabel: loc.localityLabel ?? null,
    latitude: loc.latitude !== null && loc.latitude !== undefined ? Number(loc.latitude) : null,
    longitude: loc.longitude !== null && loc.longitude !== undefined ? Number(loc.longitude) : null,
    accuracyMeters:
      loc.accuracyMeters !== null && loc.accuracyMeters !== undefined
        ? Number(loc.accuracyMeters)
        : null,
    boundaryGeoJson: loc.boundaryGeoJson ?? null,
    locationSource: (loc.locationSource as FarmLocationDto['locationSource']) || 'manual_selection',
    confirmedByUser: Boolean(loc.confirmedByUser),
  };
}

export class FarmerService implements IFarmerModule {
  public async getProfile(userId: string): Promise<FarmerProfileDto> {
    try {
      const [existingUser] = await db.select().from(users).where(eq(users.uid, userId)).limit(1);
      if (!existingUser) {
        await db.insert(users).values({ uid: userId, role: 'farmer' }).onConflictDoNothing();
      }

      const [profile] = await db
        .select()
        .from(farmerProfiles)
        .where(eq(farmerProfiles.userId, userId))
        .limit(1);

      const userFarms = await this.listFarms(userId);

      if (!profile) {
        return {
          userId,
          fullName: existingUser?.displayName || '',
          phoneNumber: existingUser?.phone || '',
          email: existingUser?.email || '',
          profilePhotoUrl: existingUser?.photoUrl || null,
          countryCode: null,
          residenceAreaId: null,
          residenceAdminHierarchy: [],
          residenceLabel: null,
          residenceLat: null,
          residenceLng: null,
          locationSkipped: false,
          province: null,
          division: null,
          district: null,
          tehsil: null,
          village: null,
          landSizeAcres: '',
          preferredLanguage: 'en',
          ttsEnabled: true,
          notificationsEnabled: true,
          primaryCrops: [],
          farms: userFarms,
        };
      }

      return {
        userId: profile.userId,
        fullName: profile.fullName || '',
        phoneNumber: profile.phoneNumber || '',
        email: profile.email || existingUser?.email || '',
        profilePhotoUrl: profile.profilePhotoUrl || existingUser?.photoUrl || null,
        countryCode: profile.countryCode ?? null,
        residenceAreaId: profile.residenceAreaId ?? null,
        residenceAdminHierarchy: profile.residenceAdminHierarchy || [],
        residenceLabel: profile.residenceLabel ?? null,
        residenceLat:
          profile.residenceLat !== null && profile.residenceLat !== undefined
            ? Number(profile.residenceLat)
            : null,
        residenceLng:
          profile.residenceLng !== null && profile.residenceLng !== undefined
            ? Number(profile.residenceLng)
            : null,
        locationSkipped: Boolean(profile.locationSkipped),
        province: profile.province ?? null,
        division: profile.division ?? null,
        district: profile.district ?? null,
        tehsil: profile.tehsil ?? null,
        village: profile.village ?? null,
        landSizeAcres: profile.landSizeAcres || '',
        preferredLanguage: profile.preferredLanguage || 'en',
        ttsEnabled: profile.ttsEnabled ?? true,
        notificationsEnabled: profile.notificationsEnabled ?? true,
        primaryCrops: profile.primaryCrops || [],
        farms: userFarms,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      };
    } catch (error) {
      console.error('[FarmerService] Error fetching profile:', error);
      throw new AppError('Unable to load farmer profile', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async upsertProfile(userId: string, data: UpdateFarmerProfileDto): Promise<FarmerProfileDto> {
    if (!userId) {
      throw new AppError('User ID is required', 400, 'INVALID_USER');
    }

    try {
      await geographyService.ensureSeeded();
      await db.insert(users).values({ uid: userId, role: 'farmer' }).onConflictDoNothing();

      const countryCode = data.countryCode ? data.countryCode.trim().toUpperCase() : undefined;
      if (countryCode) {
        const validCountry = await geographyService.getCountryByCode(countryCode);
        if (!validCountry) {
          throw new AppError(`Invalid country code: ${countryCode}`, 400, 'INVALID_COUNTRY');
        }
      }

      const [updated] = await db
        .insert(farmerProfiles)
        .values({
          userId,
          fullName: data.fullName || '',
          phoneNumber: data.phoneNumber || '',
          email: data.email || null,
          profilePhotoUrl: data.profilePhotoUrl || null,
          countryCode: countryCode ?? null,
          residenceAreaId: data.residenceAreaId ?? null,
          residenceAdminHierarchy: data.residenceAdminHierarchy ?? [],
          residenceLabel: data.residenceLabel ?? null,
          residenceLat:
            data.residenceLat !== undefined && data.residenceLat !== null
              ? String(data.residenceLat)
              : null,
          residenceLng:
            data.residenceLng !== undefined && data.residenceLng !== null
              ? String(data.residenceLng)
              : null,
          locationSkipped: Boolean(data.locationSkipped),
          province: data.province ?? null,
          division: data.division ?? null,
          district: data.district ?? null,
          tehsil: data.tehsil ?? null,
          village: data.village ?? null,
          landSizeAcres: data.landSizeAcres || '',
          preferredLanguage: data.preferredLanguage || 'en',
          ttsEnabled: data.ttsEnabled ?? true,
          notificationsEnabled: data.notificationsEnabled ?? true,
          primaryCrops: data.primaryCrops || [],
        })
        .onConflictDoUpdate({
          target: farmerProfiles.userId,
          set: {
            fullName: data.fullName !== undefined ? data.fullName : undefined,
            phoneNumber: data.phoneNumber !== undefined ? data.phoneNumber : undefined,
            email: data.email !== undefined ? data.email : undefined,
            profilePhotoUrl: data.profilePhotoUrl !== undefined ? data.profilePhotoUrl : undefined,
            countryCode: data.countryCode !== undefined ? countryCode ?? null : undefined,
            residenceAreaId: data.residenceAreaId !== undefined ? data.residenceAreaId : undefined,
            residenceAdminHierarchy:
              data.residenceAdminHierarchy !== undefined ? data.residenceAdminHierarchy : undefined,
            residenceLabel: data.residenceLabel !== undefined ? data.residenceLabel : undefined,
            residenceLat:
              data.residenceLat !== undefined
                ? data.residenceLat !== null
                  ? String(data.residenceLat)
                  : null
                : undefined,
            residenceLng:
              data.residenceLng !== undefined
                ? data.residenceLng !== null
                  ? String(data.residenceLng)
                  : null
                : undefined,
            locationSkipped:
              data.locationSkipped !== undefined ? Boolean(data.locationSkipped) : undefined,
            province: data.province !== undefined ? data.province : undefined,
            division: data.division !== undefined ? data.division : undefined,
            district: data.district !== undefined ? data.district : undefined,
            tehsil: data.tehsil !== undefined ? data.tehsil : undefined,
            village: data.village !== undefined ? data.village : undefined,
            landSizeAcres: data.landSizeAcres !== undefined ? data.landSizeAcres : undefined,
            preferredLanguage:
              data.preferredLanguage !== undefined ? data.preferredLanguage : undefined,
            ttsEnabled: data.ttsEnabled !== undefined ? data.ttsEnabled : undefined,
            notificationsEnabled:
              data.notificationsEnabled !== undefined ? data.notificationsEnabled : undefined,
            primaryCrops: data.primaryCrops !== undefined ? data.primaryCrops : undefined,
            updatedAt: new Date(),
          },
        })
        .returning();

      const userFarms = await this.listFarms(userId);
      return {
        userId: updated.userId,
        fullName: updated.fullName,
        phoneNumber: updated.phoneNumber,
        email: updated.email,
        profilePhotoUrl: updated.profilePhotoUrl,
        countryCode: updated.countryCode ?? null,
        residenceAreaId: updated.residenceAreaId ?? null,
        residenceAdminHierarchy: updated.residenceAdminHierarchy || [],
        residenceLabel: updated.residenceLabel ?? null,
        residenceLat:
          updated.residenceLat !== null && updated.residenceLat !== undefined
            ? Number(updated.residenceLat)
            : null,
        residenceLng:
          updated.residenceLng !== null && updated.residenceLng !== undefined
            ? Number(updated.residenceLng)
            : null,
        locationSkipped: Boolean(updated.locationSkipped),
        province: updated.province ?? null,
        division: updated.division ?? null,
        district: updated.district ?? null,
        tehsil: updated.tehsil ?? null,
        village: updated.village ?? null,
        landSizeAcres: updated.landSizeAcres,
        preferredLanguage: updated.preferredLanguage,
        ttsEnabled: updated.ttsEnabled ?? true,
        notificationsEnabled: updated.notificationsEnabled ?? true,
        primaryCrops: updated.primaryCrops,
        farms: userFarms,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[FarmerService] Error updating profile:', error);
      throw new AppError('Unable to update farmer profile', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async listFarms(userId: string): Promise<FarmDto[]> {
    const farmRows = await db
      .select()
      .from(farms)
      .where(eq(farms.farmerId, userId))
      .orderBy(desc(farms.isPrimary), desc(farms.createdAt));

    const results: FarmDto[] = [];
    for (const f of farmRows) {
      const locs = await db
        .select()
        .from(farmLocations)
        .where(and(eq(farmLocations.farmId, f.id), eq(farmLocations.isCurrent, true)))
        .limit(1);

      const fallbackLocs =
        locs.length > 0
          ? locs
          : await db.select().from(farmLocations).where(eq(farmLocations.farmId, f.id)).limit(1);

      results.push({
        id: f.id,
        farmCode: f.farmCode,
        farmerId: f.farmerId,
        name: f.name,
        sizeValue: f.sizeValue ?? null,
        sizeUnit: f.sizeUnit || 'hectares',
        crops: f.crops || [],
        notes: f.notes ?? null,
        isPrimary: Boolean(f.isPrimary),
        location: mapFarmLocation(fallbackLocs[0]),
        createdAt: f.createdAt ?? null,
        updatedAt: f.updatedAt ?? null,
      });
    }

    return results;
  }

  public async createFarm(userId: string, dto: UpsertFarmDto): Promise<FarmDto> {
    if (!userId) throw new AppError('User ID is required', 400, 'INVALID_USER');
    if (!dto.name || !dto.name.trim()) {
      throw new AppError('Farm name is required', 400, 'FARM_NAME_REQUIRED');
    }

    await geographyService.ensureSeeded();
    await db.insert(users).values({ uid: userId, role: 'farmer' }).onConflictDoNothing();

    if (dto.isPrimary) {
      await db.update(farms).set({ isPrimary: false }).where(eq(farms.farmerId, userId));
    }

    const existingFarms = await db.select().from(farms).where(eq(farms.farmerId, userId));
    const shouldBePrimary = Boolean(dto.isPrimary) || existingFarms.length === 0;
    const farmCode = `FARM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const [createdFarm] = await db
      .insert(farms)
      .values({
        farmCode,
        farmerId: userId,
        name: dto.name.trim(),
        sizeValue: dto.sizeValue?.trim() || null,
        sizeUnit: dto.sizeUnit || 'hectares',
        crops: Array.isArray(dto.crops) ? dto.crops : [],
        notes: dto.notes?.trim() || null,
        isPrimary: shouldBePrimary,
      })
      .returning();

    let createdLocation: typeof farmLocations.$inferSelect | null = null;
    if (dto.location?.countryCode) {
      const countryCode = dto.location.countryCode.trim().toUpperCase();
      const country = await geographyService.getCountryByCode(countryCode);
      if (!country) {
        throw new AppError(`Invalid country code: ${countryCode}`, 400, 'INVALID_COUNTRY');
      }

      let adminHierarchy = dto.location.adminHierarchy || [];
      if (dto.location.primaryAreaId && adminHierarchy.length === 0) {
        adminHierarchy = await geographyService.getAreaHierarchyPath(dto.location.primaryAreaId);
      }

      const [loc] = await db
        .insert(farmLocations)
        .values({
          farmId: createdFarm.id,
          countryCode,
          primaryAreaId: dto.location.primaryAreaId ?? null,
          adminHierarchy,
          localityLabel: dto.location.localityLabel ?? null,
          latitude:
            dto.location.latitude !== undefined && dto.location.latitude !== null
              ? String(dto.location.latitude)
              : null,
          longitude:
            dto.location.longitude !== undefined && dto.location.longitude !== null
              ? String(dto.location.longitude)
              : null,
          accuracyMeters:
            dto.location.accuracyMeters !== undefined && dto.location.accuracyMeters !== null
              ? String(dto.location.accuracyMeters)
              : null,
          boundaryGeoJson: dto.location.boundaryGeoJson ?? null,
          locationSource: dto.location.locationSource || 'manual_selection',
          confirmedByUser: Boolean(dto.location.confirmedByUser),
          isCurrent: true,
        })
        .returning();
      createdLocation = loc;
    }

    return {
      id: createdFarm.id,
      farmCode: createdFarm.farmCode,
      farmerId: createdFarm.farmerId,
      name: createdFarm.name,
      sizeValue: createdFarm.sizeValue ?? null,
      sizeUnit: createdFarm.sizeUnit,
      crops: createdFarm.crops || [],
      notes: createdFarm.notes ?? null,
      isPrimary: Boolean(createdFarm.isPrimary),
      location: mapFarmLocation(createdLocation),
      createdAt: createdFarm.createdAt ?? null,
      updatedAt: createdFarm.updatedAt ?? null,
    };
  }

  public async updateFarm(
    userId: string,
    farmId: number,
    dto: Partial<UpsertFarmDto>
  ): Promise<FarmDto> {
    const [existing] = await db
      .select()
      .from(farms)
      .where(and(eq(farms.id, farmId), eq(farms.farmerId, userId)))
      .limit(1);

    if (!existing) {
      throw new AppError('Farm not found', 404, 'FARM_NOT_FOUND');
    }

    if (dto.isPrimary) {
      await db.update(farms).set({ isPrimary: false }).where(eq(farms.farmerId, userId));
    }

    const [updated] = await db
      .update(farms)
      .set({
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        sizeValue: dto.sizeValue !== undefined ? dto.sizeValue : undefined,
        sizeUnit: dto.sizeUnit !== undefined ? dto.sizeUnit : undefined,
        crops: dto.crops !== undefined ? dto.crops : undefined,
        notes: dto.notes !== undefined ? dto.notes : undefined,
        isPrimary: dto.isPrimary !== undefined ? dto.isPrimary : undefined,
        updatedAt: new Date(),
      })
      .where(eq(farms.id, farmId))
      .returning();

    if (dto.location && dto.location.countryCode) {
      await geographyService.ensureSeeded();
      const countryCode = dto.location.countryCode.trim().toUpperCase();
      let adminHierarchy = dto.location.adminHierarchy || [];
      if (dto.location.primaryAreaId && adminHierarchy.length === 0) {
        adminHierarchy = await geographyService.getAreaHierarchyPath(dto.location.primaryAreaId);
      }

      await db
        .update(farmLocations)
        .set({ isCurrent: false, updatedAt: new Date() })
        .where(eq(farmLocations.farmId, farmId));

      await db.insert(farmLocations).values({
        farmId,
        countryCode,
        primaryAreaId: dto.location.primaryAreaId ?? null,
        adminHierarchy,
        localityLabel: dto.location.localityLabel ?? null,
        latitude:
          dto.location.latitude !== undefined && dto.location.latitude !== null
            ? String(dto.location.latitude)
            : null,
        longitude:
          dto.location.longitude !== undefined && dto.location.longitude !== null
            ? String(dto.location.longitude)
            : null,
        accuracyMeters:
          dto.location.accuracyMeters !== undefined && dto.location.accuracyMeters !== null
            ? String(dto.location.accuracyMeters)
            : null,
        boundaryGeoJson: dto.location.boundaryGeoJson ?? null,
        locationSource: dto.location.locationSource || 'manual_selection',
        confirmedByUser: Boolean(dto.location.confirmedByUser),
        isCurrent: true,
      });
    }

    const [currentLoc] = await db
      .select()
      .from(farmLocations)
      .where(and(eq(farmLocations.farmId, farmId), eq(farmLocations.isCurrent, true)))
      .limit(1);

    return {
      id: updated.id,
      farmCode: updated.farmCode,
      farmerId: updated.farmerId,
      name: updated.name,
      sizeValue: updated.sizeValue ?? null,
      sizeUnit: updated.sizeUnit,
      crops: updated.crops || [],
      notes: updated.notes ?? null,
      isPrimary: Boolean(updated.isPrimary),
      location: mapFarmLocation(currentLoc),
      createdAt: updated.createdAt ?? null,
      updatedAt: updated.updatedAt ?? null,
    };
  }

  public async deleteFarm(userId: string, farmId: number): Promise<boolean> {
    const deleted = await db
      .delete(farms)
      .where(and(eq(farms.id, farmId), eq(farms.farmerId, userId)))
      .returning();
    return deleted.length > 0;
  }

  public async getStats(userId: string): Promise<FarmerOverviewStats> {
    try {
      const [scansCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(diagnosticScans)
        .where(eq(diagnosticScans.userId, userId));

      const [farmsCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(farms)
        .where(eq(farms.farmerId, userId));

      return {
        totalScans: Number(scansCount?.count || 0),
        totalFarms: Number(farmsCount?.count || 0),
      };
    } catch (error) {
      console.error('[FarmerService] Error calculating stats:', error);
      throw new AppError('Unable to compute overview metrics', 500, 'DATABASE_ERROR', { cause: error });
    }
  }
}

export const farmerService = new FarmerService();
