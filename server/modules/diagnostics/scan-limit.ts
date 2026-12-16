// ─────────────────────────────────────────────────────────────────────────────
// server/modules/diagnostics/scan-limit.ts
// Daily scan limit per user (or IP) to control AI costs.
// ─────────────────────────────────────────────────────────────────────────────

import { redisCache } from '../../core/redis';
import { AppError } from '../../core/types';

export const DAILY_SCAN_LIMIT = 7;

export async function checkAndConsumeScanQuota(userId?: string, clientIp?: string): Promise<void> {
  const subject = userId && userId !== 'guest_farmer' ? userId : clientIp || 'anonymous';
  const dayBucket = new Date().toISOString().slice(0, 10);
  const used = await redisCache.incrWithTtl(`quota:free:${subject}:${dayBucket}`, 86400);
  if (used > DAILY_SCAN_LIMIT) {
    throw new AppError(
      `Daily scan limit (${DAILY_SCAN_LIMIT}/day) reached. Please try again tomorrow.`,
      429,
      'QUOTA_EXCEEDED'
    );
  }
}
