// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/health.controller.ts
// NestJS System Health, OpenAPI Spec, AI Pipeline Status & Telemetry Endpoints
// ─────────────────────────────────────────────────────────────────────────────

import { Controller, Get, Header } from '@nestjs/common';
import { buildApiEnvelope } from '../common/http-exception.filter';
import { openApiSpecification } from '../../core/openapi';
import { getTelemetryMetrics } from '../../core/telemetry';
import { sentry } from '../../core/sentry';
import { redisCache } from '../../core/redis';
import { storageService } from '../../modules/storage/storage.service';
import { aiOrchestrator } from '../../ai/ai.orchestrator';

@Controller('api')
export class HealthNestController {
  @Get('health')
  getHealth() {
    return buildApiEnvelope({
      status: 'healthy',
      service: 'FasalDost NestJS Backend',
      version: '2.0.0',
      framework: 'TypeScript + NestJS',
      database: 'PostgreSQL (Drizzle ORM)',
      cache: redisCache.getBackendMode() === 'redis' ? 'Redis (Connected)' : 'Redis (Memory Fallback)',
      storage: storageService.isS3Configured()
        ? 'S3-Compatible Object Storage (Cloud)'
        : 'S3-Compatible Object Storage (Local Fallback)',
      aiOrchestration: aiOrchestrator.getPipelineStatus(),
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
