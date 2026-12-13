// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/geography.controller.ts
// NestJS Controller for Global Administrative Geography & Geocoding APIs
// ─────────────────────────────────────────────────────────────────────────────

import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { geographyService } from '../../modules/geography/geography.service';
import { geocodingService } from '../../modules/geocoding/geocoding.service';
import type { AuthRequest } from '../../core/auth';
import { OptionalAuthGuard } from '../common/optional-auth.guard';
import { buildApiEnvelope } from '../common/http-exception.filter';

@Controller('api')
@UseGuards(OptionalAuthGuard)
export class GeographyNestController {
  @Get('geography/countries')
  async listCountries(@Query('q') q?: string) {
    const countries = await geographyService.listCountries(q);
    return buildApiEnvelope(countries);
  }

  @Get('geography/countries/:alpha2')
  async getCountry(@Param('alpha2') alpha2: string) {
    const country = await geographyService.getCountryByCode(alpha2);
    return buildApiEnvelope(country);
  }

  @Get('geography/suggest-country')
  async suggestCountry(
    @Headers() headers: Record<string, string | undefined>,
    @Query('timezone') timezone?: string,
    @Query('locale') locale?: string
  ) {
    const cfIpCountry = headers['cf-ipcountry'] || headers['x-vercel-ip-country'];
    const suggestion = await geographyService.suggestCountryFromContext({
      cfIpCountry,
      timezone,
      localeTag: locale,
    });
    return buildApiEnvelope(suggestion);
  }

  @Get('geography/areas')
  async getAreas(
    @Query('countryCode') countryCode: string,
    @Query('parentId') parentIdRaw?: string,
    @Query('adminLevel') adminLevelRaw?: string,
    @Query('q') search?: string,
    @Query('language') language?: string
  ) {
    if (!countryCode) {
      return buildApiEnvelope([]);
    }
    const parentId =
      parentIdRaw === 'null' || parentIdRaw === ''
        ? null
        : parentIdRaw !== undefined
          ? parseInt(parentIdRaw, 10)
          : undefined;
    const adminLevel = adminLevelRaw ? parseInt(adminLevelRaw, 10) : undefined;

    const areas = await geographyService.getAdministrativeAreas({
      countryCode,
      parentId: Number.isNaN(parentId as any) ? undefined : parentId,
      adminLevel: adminLevel && !Number.isNaN(adminLevel) ? adminLevel : undefined,
      search,
      language,
    });
    return buildApiEnvelope(areas);
  }

  @Get('geography/areas/:id/hierarchy')
  async getHierarchyPath(@Param('id') idRaw: string) {
    const areaId = parseInt(idRaw, 10);
    if (Number.isNaN(areaId)) {
      return buildApiEnvelope([]);
    }
    const path = await geographyService.getAreaHierarchyPath(areaId);
    return buildApiEnvelope(path);
  }

  @Get('geography/datasets')
  async getDatasets() {
    const registry = geographyService.getDatasetRegistry();
    return buildApiEnvelope(registry);
  }

  @Get('geocoding/forward')
  async forwardGeocode(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>,
    @Query('q') query: string,
    @Query('countryCode') countryCode?: string,
    @Query('language') language?: string,
    @Query('limit') limitRaw?: string
  ) {
    const userId = req.user?.uid || headers['x-user-uid'];
    const limit = limitRaw ? parseInt(limitRaw, 10) : 8;
    const res = await geocodingService.forwardGeocode({
      query: query || '',
      countryCode,
      language,
      limit: Number.isNaN(limit) ? 8 : limit,
      userId,
    });
    return buildApiEnvelope(res);
  }

  @Get('geocoding/reverse')
  async reverseGeocode(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>,
    @Query('lat') latRaw: string,
    @Query('lng') lngRaw: string,
    @Query('language') language?: string
  ) {
    const userId = req.user?.uid || headers['x-user-uid'];
    const latitude = parseFloat(latRaw);
    const longitude = parseFloat(lngRaw);
    const res = await geocodingService.reverseGeocode({
      latitude,
      longitude,
      language,
      userId,
    });
    return buildApiEnvelope(res);
  }

  @Post('geocoding/manual-correction')
  async recordManualCorrection(
    @Req() req: AuthRequest,
    @Headers() headers: Record<string, string | undefined>,
    @Body() body: any
  ) {
    const userId = req.user?.uid || headers['x-user-uid'];
    const saved = await geocodingService.recordManualCorrection({
      userId,
      latitude: body?.latitude,
      longitude: body?.longitude,
      countryCode: body?.countryCode || 'XX',
      originalSuggestion: body?.originalSuggestion || [],
      correctedHierarchy: body?.correctedHierarchy || [],
      formattedLabel: body?.formattedLabel,
    });
    return buildApiEnvelope(saved);
  }
}
