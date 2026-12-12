// ─────────────────────────────────────────────────────────────────────────────
// server/nest/common/http-exception.filter.ts
// Global NestJS Exception Filter matching Standard API Response Envelope
// ─────────────────────────────────────────────────────────────────────────────

import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { AppError } from '../../core/types';

export function buildApiEnvelope<T>(data: T, meta?: Record<string, any>) {
  return {
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  };
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: any;

    if (exception instanceof AppError) {
      statusCode = exception.statusCode;
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
      } else if (response && typeof response === 'object') {
        const obj = response as Record<string, any>;
        message = Array.isArray(obj.message) ? obj.message.join(', ') : obj.message || exception.message;
        code = obj.code || (statusCode === 404 ? 'NOT_FOUND' : 'HTTP_ERROR');
      }
    } else if (exception instanceof Error) {
      message = exception.message || message;
    }

    console.error(`[NestServer Error] [${code}]`, exception);

    res.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        details,
      },
      meta: {
        timestamp: new Date().toISOString(),
      },
    });
  }
}
