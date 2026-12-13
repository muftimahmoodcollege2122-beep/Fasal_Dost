// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/health.controller.ts
// NestJS System Health, OpenAPI Spec, AI Pipeline Status & Telemetry Endpoints
// ─────────────────────────────────────────────────────────────────────────────

import { Controller, Get, Header, Res } from '@nestjs/common';
import type { Response } from 'express';
import { buildApiEnvelope } from '../common/http-exception.filter';
import { config } from '../../core/config';
import { openApiSpecification } from '../../core/openapi';
import { getTelemetryMetrics } from '../../core/telemetry';
import { sentry } from '../../core/sentry';
import { redisCache } from '../../core/redis';
import { storageService } from '../../modules/storage/storage.service';
import { aiOrchestrator } from '../../ai/ai.orchestrator';
import { getDatabaseStatus, verifyDatabaseConnection } from '../../../src/db/index';

@Controller('api')
export class HealthNestController {
  @Get('health')
  async getHealth(@Res({ passthrough: true }) res?: Response) {
    const isProduction = !config.isDev;
    const dbMeta = getDatabaseStatus();
    let dbCheck: {
      mode: 'postgresql' | 'in-memory-dev';
      connected: boolean;
      latencyMs: number;
      error?: string;
    };

    try {
      dbCheck = await verifyDatabaseConnection();
    } catch (err: any) {
      dbCheck = {
        mode: dbMeta.mode,
        connected: false,
        latencyMs: 0,
        error: err?.message || 'Database check failed',
      };
    }

    const redisStatus = redisCache.getDetailedStatus();
    const storageStatus = storageService.getStorageStatus();
    const aiPipeline = aiOrchestrator.getPipelineStatus();

    const productionChecksPassed =
      !isProduction ||
      (dbCheck.mode === 'postgresql' &&
        dbCheck.connected &&
        redisStatus.distributedSafe &&
        storageStatus.durable);

    const healthy = isProduction ? productionChecksPassed : dbCheck.connected;

    if (!healthy && res) {
      res.status(503);
    }

    const dbLabel =
      dbCheck.mode === 'postgresql'
        ? dbCheck.connected
          ? 'PostgreSQL (Connected)'
          : `PostgreSQL (Disconnected: ${dbCheck.error || 'unavailable'})`
        : 'In-Memory Drizzle Store (Dev/Test Only)';

    const cacheLabel =
      redisStatus.mode === 'redis'
        ? 'Redis (Connected)'
        : redisStatus.mode === 'unavailable-production'
          ? 'Redis (Unavailable in Production)'
          : 'In-Memory Cache (Dev/Test Only)';

    const storageLabel =
      storageStatus.mode === 's3-cloud'
        ? 'S3-Compatible Object Storage (Cloud)'
        : storageStatus.mode === 'misconfigured-production'
          ? 'S3-Compatible Object Storage (Missing in Production)'
          : 'Local /public/uploads (Dev/Test Only)';

    return buildApiEnvelope({
      status: healthy ? 'healthy' : 'unhealthy',
      environment: config.nodeEnv,
      service: 'FasalDost NestJS Backend',
      version: '2.0.0',
      framework: 'TypeScript + NestJS',
      database: dbLabel,
      cache: cacheLabel,
      storage: storageLabel,
      productionReadiness: {
        isProduction,
        postgresqlCanonical: dbCheck.mode === 'postgresql' && dbCheck.connected,
        redisDistributedReady: redisStatus.distributedSafe,
        durableStorageReady: storageStatus.durable,
      },
      aiOrchestration: aiPipeline,
      telemetry: 'OpenTelemetry + Sentry',
      contract: 'REST + OpenAPI 3.1.0',
      modules: ['auth', 'diagnostics', 'farmers', 'advisory', 'storage', 'search', 'ai'],
      timestamp: new Date().toISOString(),
    });
  }

  @Get('ai/pipeline')
  getAiPipelineStatus() {
    return buildApiEnvelope(aiOrchestrator.getPipelineStatus());
  }

  @Get('docs/openapi.json')
  getOpenApiJson() {
    return openApiSpecification;
  }

  @Get('docs')
  @Header('Content-Type', 'text/html')
  getDocsHtml() {
    return `<!DOCTYPE html>
<html>
<head>
  <title>FasalDost API Docs (OpenAPI 3.1)</title>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
  <style>body { margin: 0; background: #fafafa; font-family: sans-serif; }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: '/api/docs/openapi.json',
      dom_id: '#swagger-ui',
      deepLinking: true,
      presets: [SwaggerUIBundle.presets.apis]
    });
  </script>
</body>
</html>`;
  }

  @Get('telemetry/metrics')
  getMetrics() {
    return buildApiEnvelope({ metrics: getTelemetryMetrics() });
  }

  @Get('telemetry/errors')
  getErrors() {
    return buildApiEnvelope({ errors: sentry.getEvents() });
  }
}
