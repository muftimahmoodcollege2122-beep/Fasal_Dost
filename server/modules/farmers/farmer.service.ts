// ─────────────────────────────────────────────────────────────────────────────
// server/modules/farmers/farmer.service.ts
// Farmer Module Service Implementation using PostgreSQL & Drizzle ORM
// ─────────────────────────────────────────────────────────────────────────────

import { eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { farmerProfiles, users, diagnosticScans } from '../../../src/db/schema.ts';
import {
  IFarmerModule,
  FarmerProfileDto,
  UpdateFarmerProfileDto,
  FarmerOverviewStats,
} from './farmer.interface';
import { AppError } from '../../core/types';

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

      if (!profile) {
        return {
          userId,
          fullName: existingUser?.displayName || '',
          phoneNumber: existingUser?.phone || '',
          email: existingUser?.email || '',
          profilePhotoUrl: existingUser?.photoUrl || null,
          province: '',
          division: '',
          district: '',
          tehsil: '',
          village: '',
          landSizeAcres: '',
          preferredLanguage: 'en',
          primaryCrops: [],
        };
      }

      return {
        userId: profile.userId,
        fullName: profile.fullName || '',
        phoneNumber: profile.phoneNumber || '',
        email: profile.email || existingUser?.email || '',
        profilePhotoUrl: profile.profilePhotoUrl || existingUser?.photoUrl || null,
        province: profile.province || '',
        division: profile.division || '',
        district: profile.district || '',
        tehsil: profile.tehsil || '',
        village: profile.village || '',
        landSizeAcres: profile.landSizeAcres || '',
        preferredLanguage: profile.preferredLanguage || 'en',
        primaryCrops: profile.primaryCrops || [],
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
      await db.insert(users).values({ uid: userId, role: 'farmer' }).onConflictDoNothing();

      const [updated] = await db
        .insert(farmerProfiles)
        .values({
          userId,
          fullName: data.fullName || '',
          phoneNumber: data.phoneNumber || '',
          email: data.email || null,
          profilePhotoUrl: data.profilePhotoUrl || null,
          province: data.province || '',
          division: data.division || '',
          district: data.district || '',
          tehsil: data.tehsil || '',
          village: data.village || '',
          landSizeAcres: data.landSizeAcres || '',
          preferredLanguage: data.preferredLanguage || 'en',
          primaryCrops: data.primaryCrops || [],
        })
        .onConflictDoUpdate({
          target: farmerProfiles.userId,
          set: {
            fullName: data.fullName !== undefined ? data.fullName : undefined,
            phoneNumber: data.phoneNumber !== undefined ? data.phoneNumber : undefined,
            email: data.email !== undefined ? data.email : undefined,
            profilePhotoUrl: data.profilePhotoUrl !== undefined ? data.profilePhotoUrl : undefined,
            province: data.province !== undefined ? data.province : undefined,
            division: data.division !== undefined ? data.division : undefined,
            district: data.district !== undefined ? data.district : undefined,
            tehsil: data.tehsil !== undefined ? data.tehsil : undefined,
            village: data.village !== undefined ? data.village : undefined,
            landSizeAcres: data.landSizeAcres !== undefined ? data.landSizeAcres : undefined,
            preferredLanguage: data.preferredLanguage !== undefined ? data.preferredLanguage : undefined,
            primaryCrops: data.primaryCrops !== undefined ? data.primaryCrops : undefined,
            updatedAt: new Date(),
          },
        })
        .returning();

      return {
        userId: updated.userId,
        fullName: updated.fullName,
        phoneNumber: updated.phoneNumber,
        email: updated.email,
        profilePhotoUrl: updated.profilePhotoUrl,
        province: updated.province,
        division: updated.division,
        district: updated.district,
        tehsil: updated.tehsil,
        village: updated.village,
        landSizeAcres: updated.landSizeAcres,
        preferredLanguage: updated.preferredLanguage,
        primaryCrops: updated.primaryCrops,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
    } catch (error) {
      console.error('[FarmerService] Error updating profile:', error);
      throw new AppError('Unable to update farmer profile', 500, 'DATABASE_ERROR', { cause: error });
    }
  }

  public async getStats(userId: string): Promise<FarmerOverviewStats> {
    try {
      const [scansCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(diagnosticScans)
        .where(eq(diagnosticScans.userId, userId));

      return {
        totalScans: Number(scansCount?.count || 0),
      };
    } catch (error) {
      console.error('[FarmerService] Error calculating stats:', error);
      throw new AppError('Unable to compute overview metrics', 500, 'DATABASE_ERROR', { cause: error });
    }
  }
}

export const farmerService = new FarmerService();
