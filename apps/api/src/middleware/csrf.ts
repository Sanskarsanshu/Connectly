import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { allowedOrigins } from '../config/env.js';
import { CSRF_COOKIE_NAME } from '../utils/cookies.js';
import { AppError } from './errorHandler.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_PATHS = new Set(['/api/v1/webhooks/livekit']);

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (CSRF_EXEMPT_PATHS.has(req.path)) {
    next();
    return;
  }

  const origin = req.header('origin');
  if (origin && !allowedOrigins.includes(origin)) {
    next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not permitted'));
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.header('x-csrf-token');

  if (!cookieToken || !headerToken || typeof cookieToken !== 'string') {
    next(new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token'));
    return;
  }

  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    next(new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token'));
    return;
  }

  next();
}
