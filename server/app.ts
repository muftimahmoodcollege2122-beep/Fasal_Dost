// ─────────────────────────────────────────────────────────────────────────────
// server/app.ts
// TypeScript + NestJS Application Bootstrap with PostgreSQL, Redis, S3 & AI Layer
// ─────────────────────────────────────────────────────────────────────────────

import 'reflect-metadata';
import path from 'path';
import cors from 'cors';
import express, { Express } from 'express';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { openTelemetryMiddleware } from './core/telemetry';
import { config } from './core/config';
import { storageService } from './modules/storage/storage.service';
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
  expressApp.use(openTelemetryMiddleware);

  // Production fails fast if durable S3 object storage is not configured
  if (!config.isDev) {
    storageService.assertDurableStorageForProduction();
  }

  // Local /public/uploads static serving is permitted ONLY in dev/test environments
  if (config.isDev) {
    expressApp.use('/uploads', express.static(path.join(process.cwd(), 'public', 'uploads')));
  }
  expressApp.use('/assets', express.static(path.join(process.cwd(), 'assets')));

  // Expo Go Mobile Manifest Handler
  const serveExpoManifest = (req: express.Request, res: express.Response) => {
    const publicHost = 'ais-dev-hexsq6a75nx3v7mukdbtq4-171051146732.asia-southeast1.run.app';
    const baseUrl = `https://${publicHost}`;
    const rawSdk =
      (req.headers['exponent-sdk-version'] as string) ||
      (req.headers['expo-sdk-version'] as string) ||
      '52.0.0';
    const sdkVersion = rawSdk.trim();

    const manifest = {
      name: 'FasalDost',
      description: 'FasalDost Agricultural Intelligence',
      slug: 'fasaldost',
      version: '2.0.0',
      orientation: 'portrait',
      primaryColor: '#0f172a',
      iconUrl: `${baseUrl}/assets/icon.png`,
      hostUri: publicHost,
      splash: {
        image: `${baseUrl}/assets/splash.png`,
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
      },
      android: {
        package: 'pk.fasaldost.app',
        adaptiveIcon: {
          foregroundImage: `${baseUrl}/assets/adaptive-icon.png`,
          backgroundColor: '#ffffff',
        },
      },
      ios: {
        bundleIdentifier: 'pk.fasaldost.app',
        supportsTablet: true,
      },
      sdkVersion,
      bundleUrl: `${baseUrl}/mobile/index.bundle`,
      debuggerHost: publicHost,
      mainModuleName: 'App',
      extra: {
        expoClient: {
          name: 'FasalDost',
          slug: 'fasaldost',
          version: '2.0.0',
          orientation: 'portrait',
          icon: './assets/icon.png',
        },
      },
    };

    res.setHeader('expo-protocol-version', '0');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('content-type', 'application/expo+json');
    res.json(manifest);
  };

  expressApp.get(['/manifest', '/.expo/manifest', '/api/expo/manifest'], serveExpoManifest);

  expressApp.get(['/mobile/index.bundle', '/mobile-bundle.js'], (_req, res) => {
    const bundlePath = path.join(process.cwd(), 'public', 'mobile-bundle.js');
    res.setHeader('Content-Type', 'application/javascript');
    res.sendFile(bundlePath);
  });

  // Intercept root if requested by Expo Go mobile app
  expressApp.use((req, res, next) => {
    const isExpo =
      req.path === '/' &&
      (req.headers['expo-platform'] ||
        req.headers['exponent-sdk-version'] ||
        req.headers['expo-sdk-version'] ||
        (req.headers['accept'] && req.headers['accept'].includes('application/expo+json')));

    if (isExpo) {
      return serveExpoManifest(req, res);
    }
    next();
  });

  if (beforeInitHook) {
    await beforeInitHook(expressApp);
  }

  await nestApp.init();

  return { nestApp, expressApp };
}
