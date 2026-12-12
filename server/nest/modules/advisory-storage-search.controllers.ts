// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/advisory-storage-search.controllers.ts
// NestJS Advisory, S3-Compatible Storage, and Search Controllers
// ─────────────────────────────────────────────────────────────────────────────

import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { advisoryService } from '../../modules/advisory/advisory.service';
import { storageService } from '../../modules/storage/storage.service';
import { searchEngine } from '../../modules/search/search.service';
import { AppError } from '../../core/types';
import { buildApiEnvelope } from '../common/http-exception.filter';

@Controller('api/advisory')
export class AdvisoryNestController {
  @Get('mandi-rates')
  async getMandiRates(
    @Query('crop') crop?: string,
    @Query('province') province?: string
  ) {
    const rates = await advisoryService.getMandiRates(crop, province);
    return buildApiEnvelope(rates, { count: rates.length });
  }

  @Get('weather-alerts')
  async getWeatherAlerts(@Query('crop') crop?: string) {
    const advisories = await advisoryService.getWeatherAlerts(crop);
    return buildApiEnvelope(advisories, { count: advisories.length });
  }
}

@Controller('api/storage')
export class StorageNestController {
  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  async upload(@Body() body: any) {
    const { folder = 'general', fileData, originalName } = body || {};

    if (!fileData) {
      throw new AppError(
        'File data (base64 string) is required for upload',
        400,
        'VALIDATION_ERROR'
      );
    }

    const sanitizedFolder = String(folder)
      .replace(/[^a-zA-Z0-9_\-\/]/g, '')
      .replace(/\.\./g, '');

    const result = await storageService.uploadMedia(sanitizedFolder, fileData, originalName);
    return buildApiEnvelope(result);
  }
}

@Controller('api/search')
export class SearchNestController {
  @Get()
  async search(
    @Query('q') q?: string,
    @Query('category') category?: any,
    @Query('province') province?: string,
    @Query('limit') limitRaw?: string,
    @Query('offset') offsetRaw?: string
  ) {
    const limit = limitRaw ? parseInt(limitRaw, 10) : 20;
    const offset = offsetRaw ? parseInt(offsetRaw, 10) : 0;

    const result = await searchEngine.search({
      q,
      category,
      province,
      limit,
      offset,
    });

    return buildApiEnvelope(result);
  }
}
