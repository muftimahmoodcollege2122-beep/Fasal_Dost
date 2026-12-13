// ─────────────────────────────────────────────────────────────────────────────
// server.ts
// Root entry point for FasalDost NestJS Backend + Vite React Web Server
// Supports CDN-ready static cache headers & graceful rolling-deploy shutdown
// ─────────────────────────────────────────────────────────────────────────────

import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config({ override: true });
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import qrcode from 'qrcode-terminal';
import { createApp } from './server/app';
import { config } from './server/core/config';
import { redisCache } from './server/core/redis';
import { closeDatabasePool, verifyDatabaseConnection } from './src/db/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const { nestApp } = await createApp(async (expressApp) => {
    if (config.isDev) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });

      expressApp.use((req, res, next) => {
        if (
          req.path.startsWith('/api') ||
          req.path.startsWith('/uploads') ||
          req.path.startsWith('/assets') ||
          req.path.startsWith('/manifest') ||
          req.path.startsWith('/.expo') ||
          req.path.startsWith('/mobile')
        ) {
          return next();
        }
        return vite.middlewares(req, res, next);
      });
    } else if (process.env.SERVE_WEB_BUNDLE !== 'false') {
      const distPath = path.resolve(__dirname, 'dist');

      // CDN-compatible caching rules for built Vite bundle
      expressApp.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            const rel = path.relative(distPath, filePath).replace(/\\/g, '/');
            if (
              rel === 'index.html' ||
              rel === 'sw.js' ||
              rel === 'version.json' ||
              rel === 'manifest.webmanifest'
            ) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            } else if (rel.startsWith('assets/')) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          },
        })
      );

      expressApp.use((req, res, next) => {
        if (
          req.method !== 'GET' ||
          req.path.startsWith('/api') ||
          req.path.startsWith('/uploads') ||
          req.path.startsWith('/assets') ||
          req.path.startsWith('/manifest') ||
          req.path.startsWith('/.expo') ||
          req.path.startsWith('/mobile')
        ) {
          return next();
        }
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  });

  await verifyDatabaseConnection();
  await redisCache.verifyConnection();

  await nestApp.listen(config.port, '0.0.0.0');

  let shuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[FasalDost NestJS Backend] Received ${signal}; draining connections...`);

    const forceTimer = setTimeout(() => {
      console.error('[FasalDost NestJS Backend] Forced shutdown after 10s drain timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    try {
      await nestApp.close();
      await Promise.allSettled([closeDatabasePool(), redisCache.disconnect()]);
      clearTimeout(forceTimer);
      console.log('[FasalDost NestJS Backend] Graceful shutdown complete.');
      process.exit(0);
    } catch (err) {
      console.error('[FasalDost NestJS Backend] Error during shutdown:', err);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });

  const rawHost = 'ais-dev-hexsq6a75nx3v7mukdbtq4-171051146732.asia-southeast1.run.app';
  const expoUrl = `exp://${rawHost}`;
  const webUrl = `https://${rawHost}`;

  console.log(`[FasalDost NestJS Backend] Operational on port ${config.port} (${config.nodeEnv})`);
  if (config.isDev) {
    console.log(`\n======================================================`);
    console.log(` EXPO GO MOBILE APP QR CODE:`);
    console.log(` Scan this inside your Expo Go mobile app:`);
    console.log(` Protocol URL: ${expoUrl}`);
    console.log(` Web URL:     ${webUrl}`);
    console.log(` Manifest:    ${webUrl}/manifest`);
    console.log(`======================================================\n`);
    qrcode.generate(expoUrl, { small: true }, (qr) => {
      console.log(qr);
      console.log(`\n[Scan with Expo Go mobile app camera to load FasalDost]\n`);
    });
  }
}

startServer().catch((err) => {
  console.error('[FasalDost NestJS Backend] Failed to bootstrap server:', err);
  process.exit(1);
});
