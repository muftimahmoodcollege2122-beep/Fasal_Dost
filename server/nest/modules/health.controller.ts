// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/health.controller.ts
// NestJS System Health Endpoint
// ─────────────────────────────────────────────────────────────────────────────

import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { buildApiEnvelope } from '../common/http-exception.filter';
import { config } from '../../core/config';
import { redisCache } from '../../core/redis';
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
    const aiPipeline = aiOrchestrator.getPipelineStatus();

    const productionChecksPassed =
      !isProduction ||
      (dbCheck.mode === 'postgresql' &&
        dbCheck.connected &&
        redisStatus.distributedSafe);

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

    return buildApiEnvelope({
      status: healthy ? 'healthy' : 'unhealthy',
      environment: config.nodeEnv,
      service: 'FasalDost NestJS Backend',
      version: '2.0.0',
      framework: 'TypeScript + NestJS',
      database: dbLabel,
      cache: cacheLabel,
      productionReadiness: {
        isProduction,
        postgresqlCanonical: dbCheck.mode === 'postgresql' && dbCheck.connected,
        redisDistributedReady: redisStatus.distributedSafe,
      },
      aiOrchestration: aiPipeline,
      modules: ['auth', 'diagnostics', 'farmers', 'ai'],
      timestamp: new Date().toISOString(),
    });
  }
}
