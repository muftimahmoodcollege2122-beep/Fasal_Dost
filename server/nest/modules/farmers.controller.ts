// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/farmers.controller.ts
// NestJS Farmers Profile, Farms, & Stats Controller (/api/farmers/*)
// ─────────────────────────────────────────────────────────────────────────────

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { farmerService } from '../../modules/farmers/farmer.service';
import type { AuthRequest } from '../../core/auth';
import { OptionalAuthGuard } from '../common/optional-auth.guard';
import { buildApiEnvelope } from '../common/http-exception.filter';

function resolveUid(
  paramUid: string | undefined,
  req: AuthRequest,
  headers?: Record<string, string | undefined>
): string {
  return paramUid || req.user?.uid || headers?.['x-user-uid'] || 'guest';
}

@Controller('api/farmers')
@UseGuards(OptionalAuthGuard)
export class FarmersNestController {
  @Get('profile')
  async getCurrentProfile(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const profile = await farmerService.getProfile(uid);
    const stats = await farmerService.getStats(uid);
    return buildApiEnvelope({ ...profile, stats });
  }

  @Get('profile/:uid')
  async getProfileByUid(
    @Param('uid') paramUid: string,
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(paramUid, req, headers);
    const profile = await farmerService.getProfile(uid);
    const stats = await farmerService.getStats(uid);
    return buildApiEnvelope({ ...profile, stats });
  }

  @Get('stats')
  async getStats(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const stats = await farmerService.getStats(uid);
    return buildApiEnvelope(stats);
  }

  @Put('profile')
  async updateCurrentProfile(
    @Req() req: AuthRequest,
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const updated = await farmerService.upsertProfile(uid, body);
    return buildApiEnvelope(updated);
  }

  @Put('profile/:uid')
  async updateProfileByUid(
    @Param('uid') paramUid: string,
    @Req() req: AuthRequest,
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(paramUid, req, headers);
    const updated = await farmerService.upsertProfile(uid, body);
    return buildApiEnvelope(updated);
  }

  // ── Multi-Farm Endpoints (Separated from Farmer Residence) ────────────────
  @Get('farms')
  async listMyFarms(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const farmsList = await farmerService.listFarms(uid);
    return buildApiEnvelope(farmsList);
  }

  @Post('farms')
  async createFarm(
    @Req() req: AuthRequest,
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const created = await farmerService.createFarm(uid, body);
    return buildApiEnvelope(created);
  }

  @Put('farms/:farmId')
  async updateFarm(
    @Param('farmId') farmIdRaw: string,
    @Req() req: AuthRequest,
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const farmId = parseInt(farmIdRaw, 10);
    const updated = await farmerService.updateFarm(uid, farmId, body);
    return buildApiEnvelope(updated);
  }

  @Delete('farms/:farmId')
  async deleteFarm(
    @Param('farmId') farmIdRaw: string,
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const uid = resolveUid(undefined, req, headers);
    const farmId = parseInt(farmIdRaw, 10);
    const deleted = await farmerService.deleteFarm(uid, farmId);
    return buildApiEnvelope({ deleted, farmId });
  }
}
