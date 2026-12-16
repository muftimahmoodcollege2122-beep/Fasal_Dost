// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/geography.controller.ts
// NestJS Controller for Global Administrative Geography & Geocoding APIs
// ─────────────────────────────────────────────────────────────────────────────

import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { geographyService } from '../../modules/geography/geography.service';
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
}
