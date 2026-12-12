// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/diagnostics.controller.ts
// NestJS Crop Disease Diagnostics Controller (/api/diagnostics/*)
// ─────────────────────────────────────────────────────────────────────────────

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { diagnosticsService } from '../../modules/diagnostics/diagnostics.service';
import { aiOrchestrator } from '../../ai/ai.orchestrator';
import type { AuthRequest } from '../../core/auth';
import { OptionalAuthGuard } from '../common/optional-auth.guard';
import { buildApiEnvelope } from '../common/http-exception.filter';

@Controller('api/diagnostics')
export class DiagnosticsNestController {
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalAuthGuard)
  async scan(
    @Req() req: AuthRequest,
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const {
      imageBase64,
      cropName,
      language,
      province,
      district,
      apiKey,
      openRouterApiKey,
      openRouterModel,
    } = body || {};

    const customApiKey = headers['x-gemini-api-key'] || apiKey || undefined;
    const customOpenRouterKey = headers['x-openrouter-api-key'] || openRouterApiKey || undefined;
    const customOpenRouterModel = headers['x-openrouter-model'] || openRouterModel || undefined;
    const userLang = headers['x-app-language'] || language || 'en';
    const userId = req.user?.uid || headers['x-user-uid'] || undefined;
    const clientIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';

    const result = await diagnosticsService.analyzeAndRecordCrop({
      imageBase64,
      cropName,
      language: userLang,
      userId,
      clientIp,
      province,
      district,
      apiKey: customApiKey,
      openRouterApiKey: customOpenRouterKey,
      openRouterModel: customOpenRouterModel,
    });

    return buildApiEnvelope(result, {
      crop: result.crop_detected_en,
      scanCode: result.scanCode,
      rejectionCode: result.rejection_code,
      pipelineVersion: result.pipeline_version,
    });
  }

  @Post('tts')
  @HttpCode(HttpStatus.OK)
  async synthesizeSpeech(
    @Body() body: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    const { text, language, voiceName } = body || {};
    const userLang = headers['x-app-language'] || language || 'ur';
    const result = await diagnosticsService.generateSpeech(text, userLang, voiceName);
    return buildApiEnvelope(result);
  }

  @Get('history')
  @UseGuards(OptionalAuthGuard)
  async getHistory(
    @Req() req: AuthRequest,
    @Query('limit') limitRaw?: string,
    @Headers() headers?: Record<string, string | undefined>
  ) {
    const userId = req.user?.uid || headers?.['x-user-uid'] || 'guest';
    const limit = limitRaw ? parseInt(limitRaw, 10) : 20;
    const history = await diagnosticsService.getScanHistory(userId, limit);
    return buildApiEnvelope(history, { count: history.length });
  }

  @Get('history/:scanCode')
  @UseGuards(OptionalAuthGuard)
  async getScanByCode(
    @Param('scanCode') scanCode: string,
    @Req() req: AuthRequest,
    @Res() res: Response,
    @Headers() headers?: Record<string, string | undefined>
  ) {
    const userId = req.user?.uid || headers?.['x-user-uid'] || undefined;
    const scan = await diagnosticsService.getScanByCode(scanCode, userId);
    if (!scan) {
      return res
        .status(HttpStatus.NOT_FOUND)
        .json({ success: false, error: { message: 'Scan not found', code: 'NOT_FOUND' } });
    }
    return res.status(HttpStatus.OK).json(buildApiEnvelope(scan));
  }

  @Delete('history/:scanCode')
  @UseGuards(OptionalAuthGuard)
  async deleteScan(
    @Param('scanCode') scanCode: string,
    @Req() req: AuthRequest,
    @Headers() headers?: Record<string, string | undefined>
  ) {
    const userId = req.user?.uid || headers?.['x-user-uid'] || undefined;
    await diagnosticsService.deleteScan(scanCode, userId);
    return buildApiEnvelope({ deleted: true, scanCode });
  }

  @Delete('history')
  @UseGuards(OptionalAuthGuard)
  async clearHistory(
    @Req() req: AuthRequest,
    @Headers() headers?: Record<string, string | undefined>
  ) {
    const userId = req.user?.uid || headers?.['x-user-uid'] || 'guest';
    await diagnosticsService.clearHistory(userId);
    return buildApiEnvelope({ cleared: true });
  }

  @Get('crops')
  async getSupportedCrops() {
    const crops = await diagnosticsService.getSupportedCrops();
    return buildApiEnvelope({ crops, count: crops.length });
  }

  @Get('health')
  getDiagnosticsHealth() {
    return {
      visionReady: !!(process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY),
      pipelineVersion: aiOrchestrator.getPipelineStatus().pipelineVersion,
    };
  }
}
