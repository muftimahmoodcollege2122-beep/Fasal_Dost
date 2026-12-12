# FasalDost (فصل دوست) — AI Crop Disease Diagnostics

FasalDost is a cross-platform agricultural diagnostics application for detecting crop diseases from leaf photos with multilingual AI guidance and studio voice narration.

## Architecture Overview

- **Android & iOS Mobile**: React Native + Expo (`mobile/`)
- **Web Application**: React 19 + TypeScript + Tailwind CSS + Vite (`src/`)
- **Backend**: TypeScript + NestJS (`server/nest/`, `server/app.ts`, `server.ts`)
- **Primary Database**: PostgreSQL via Drizzle ORM (`src/db/`)
- **Cache & Background Jobs**: Redis (`ioredis` with in-memory fallback in `server/core/redis.ts` & `server/core/queue.ts`)
- **Image / Object Storage**: S3-compatible object storage (`@aws-sdk/client-s3` with local fallback in `server/modules/storage/storage.service.ts`)
- **AI Orchestration**: Independent AI service layer (`server/ai/`) supporting external AI service delegation and multi-provider routing
- **Image Diagnosis**: Specialized vision models + multi-stage validated diagnostic pipeline (`server/ai/pipeline/diagnostic-pipeline.ts`)
