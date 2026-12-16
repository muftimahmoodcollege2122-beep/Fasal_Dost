// ─────────────────────────────────────────────────────────────────────────────
// server/nest/app.module.ts
// Root NestJS Application Module for FasalDost Backend
// ─────────────────────────────────────────────────────────────────────────────

import { Module } from '@nestjs/common';
import { OptionalAuthGuard } from './common/optional-auth.guard';
import { HealthNestController } from './modules/health.controller';
import { AuthNestController } from './modules/auth.controller';
import { DiagnosticsNestController } from './modules/diagnostics.controller';
import { FarmersNestController } from './modules/farmers.controller';
import { GeographyNestController } from './modules/geography.controller';

@Module({
  controllers: [
    HealthNestController,
    AuthNestController,
    DiagnosticsNestController,
    FarmersNestController,
    GeographyNestController,
  ],
  providers: [OptionalAuthGuard],
})
export class AppModule {}
