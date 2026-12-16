// ─────────────────────────────────────────────────────────────────────────────
// server/nest/modules/auth.controller.ts
// NestJS Authentication Controller (/api/auth/*)
// ─────────────────────────────────────────────────────────────────────────────

import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { authService } from '../../modules/auth/auth.service';
import type { AuthRequest } from '../../core/auth';
import { OptionalAuthGuard } from '../common/optional-auth.guard';
import { buildApiEnvelope } from '../common/http-exception.filter';

@Controller('api/auth')
export class AuthNestController {
  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalAuthGuard)
  async sync(@Req() req: AuthRequest, @Body() body: any) {
    const { uid, email, phone, displayName, photoUrl, platform } = body || {};
    const effectiveUid = uid || req.user?.uid;
    const synced = await authService.syncUser({
      uid: effectiveUid,
      email,
      phone,
      displayName,
      photoUrl,
      platform,
    });
    return buildApiEnvelope(synced);
  }

  @Post('send-email-otp')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalAuthGuard)
  async sendEmailOtp(@Body() body: any) {
    const { email, farmerName } = body || {};
    const result = await authService.sendEmailOtp(email, farmerName);
    return buildApiEnvelope(result);
  }

  @Post('register')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalAuthGuard)
  async registerFarmer(@Body() body: any) {
    const { firstName, middleName, lastName, email, phone, password, otp } = body || {};
    const user = await authService.registerFarmer({
      firstName,
      middleName,
      lastName,
      email,
      phone,
      password,
      otp,
    });
    return buildApiEnvelope(user);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalAuthGuard)
  async loginFarmer(@Body() body: any) {
    const { email, password } = body || {};
    const user = await authService.loginFarmer({ email, password });
    return buildApiEnvelope(user);
  }
}
