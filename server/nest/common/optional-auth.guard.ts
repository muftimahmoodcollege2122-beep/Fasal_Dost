// ─────────────────────────────────────────────────────────────────────────────
// server/nest/common/optional-auth.guard.ts
// NestJS Cross-Platform Optional Auth Guard (Web, Android, iOS)
// ─────────────────────────────────────────────────────────────────────────────

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { optionalAuth, type AuthRequest } from '../../core/auth';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const res = context.switchToHttp().getResponse();

    await new Promise<void>((resolve) => {
      optionalAuth(req, res, () => resolve());
    });

    return true;
  }
}
