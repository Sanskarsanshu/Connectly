import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'connectly_access';
export const REFRESH_COOKIE_NAME = 'connectly_refresh';
export const CSRF_COOKIE_NAME = 'connectly_csrf';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function baseCookieOptions(): CookieOptions {
  const sameSite =
    env.COOKIE_SAME_SITE ?? (env.isProduction && !env.SERVE_WEB_DIST ? 'none' : 'lax');
  const secure = env.isProduction || sameSite === 'none';

  return {
    secure,
    sameSite,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    ...(sameSite === 'none' && secure ? { partitioned: true } : {}),
  };
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string; csrfToken: string },
): void {
  const base = baseCookieOptions();

  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...base,
    httpOnly: true,
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...base,
    httpOnly: true,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });

  res.cookie(CSRF_COOKIE_NAME, tokens.csrfToken, {
    ...base,
    httpOnly: false,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function setCsrfCookie(res: Response, csrfToken: string): void {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...baseCookieOptions(),
    httpOnly: false,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  const base = baseCookieOptions();
  res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false });
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}
