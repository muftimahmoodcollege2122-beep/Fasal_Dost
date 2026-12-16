// ─────────────────────────────────────────────────────────────────────────────
// server/app.ts
// TypeScript + NestJS Application Bootstrap with PostgreSQL, Redis & AI Layer
// ─────────────────────────────────────────────────────────────────────────────

import 'reflect-metadata';
import path from 'path';
import cors from 'cors';
import express, { Express } from 'express';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './nest/app.module';
import { GlobalHttpExceptionFilter } from './nest/common/http-exception.filter';

export interface NestServerContext {
  nestApp: NestExpressApplication;
  expressApp: Express;
}

export async function createApp(
  beforeInitHook?: (expressApp: Express) => Promise<void> | void
): Promise<NestServerContext> {
  const nestApp = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: ['error', 'warn'],
  });

  nestApp.useGlobalFilters(new GlobalHttpExceptionFilter());

  const expressApp = nestApp.getHttpAdapter().getInstance() as Express;

  // Core Global Middlewares
  expressApp.use(cors());
  expressApp.use(express.json({ limit: '50mb' }));
  expressApp.use(express.urlencoded({ extended: true, limit: '50mb' }));
  expressApp.use('/assets', express.static(path.join(process.cwd(), 'assets')));
  if (beforeInitHook) {
    await beforeInitHook(expressApp);
  }

  await nestApp.init();

  return { nestApp, expressApp };
}
