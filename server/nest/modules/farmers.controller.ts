// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/farmers.controller.ts
// NestJS Farmers Profile & Stats Controller (/api/farmers/*)
// ─────────────────────────────────────────────────────────────────────────────

import { Body, Controller, Get, Headers, Param, Put, Req, UseGuards } from '@nestjs/common';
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
}
