import type { NextFunction, Request, Response } from 'express';
import type { AppCapabilities } from '@connectly/shared';
import { env } from '../../config/env.js';
import { toSelfUser } from '../../models/User.js';
import {
  clearAuthCookies,
  CSRF_COOKIE_NAME,
  generateOpaqueToken,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  setCsrfCookie,
} from '../../utils/cookies.js';
import { signSocketToken } from '../../utils/tokens.js';
import {
  loginUser,
  logoutSession,
  registerUser,
  refreshUserSession,
} from './authService.js';

export function getAppCapabilities(): AppCapabilities {
  return {
    mediaConfigured: env.isLiveKitConfigured,
    maxGroupParticipants: env.MAX_GROUP_PARTICIPANTS,
    livekitUrl: env.isLiveKitConfigured ? env.LIVEKIT_URL : null,
  };
}

export function getCsrfHandler(req: Request, res: Response): void {
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfToken =
    typeof existing === 'string' && existing.length >= 24 ? existing : generateOpaqueToken(24);
  setCsrfCookie(res, csrfToken);
  res.json({
    success: true,
    data: { csrfToken, capabilities: getAppCapabilities() },
    requestId: req.requestId,
  });
}

export async function registerHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await registerUser(req.body, req.header('user-agent'));
    setAuthCookies(res, result);
    res.status(201).json({
      success: true,
      data: {
        user: toSelfUser(result.user, true),
        csrfToken: result.csrfToken,
        capabilities: getAppCapabilities(),
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await loginUser(req.body, req.header('user-agent'));
    setAuthCookies(res, result);
    res.json({
      success: true,
      data: {
        user: toSelfUser(result.user, true),
        csrfToken: result.csrfToken,
        capabilities: getAppCapabilities(),
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await refreshUserSession(rawRefresh, req.header('user-agent'));
    setAuthCookies(res, result);
    res.json({
      success: true,
      data: {
        user: toSelfUser(result.user, true),
        csrfToken: result.csrfToken,
        capabilities: getAppCapabilities(),
      },
      requestId: req.requestId,
    });
  } catch (err) {
    clearAuthCookies(res);
    next(err);
  }
}

export async function logoutHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    await logoutSession(rawRefresh);
    clearAuthCookies(res);
    const csrfToken = generateOpaqueToken(24);
    setCsrfCookie(res, csrfToken);
    res.json({
      success: true,
      data: { loggedOut: true, csrfToken },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export function meHandler(req: Request, res: Response): void {
  const existingCsrf = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfToken =
    typeof existingCsrf === 'string' && existingCsrf.length >= 24
      ? existingCsrf
      : generateOpaqueToken(24);
  setCsrfCookie(res, csrfToken);
  res.json({
    success: true,
    data: {
      user: toSelfUser(req.user!, true),
      csrfToken,
      capabilities: getAppCapabilities(),
    },
    requestId: req.requestId,
  });
}

export function getSocketTokenHandler(req: Request, res: Response): void {
  const socketToken = signSocketToken({
    sub: req.user!._id.toString(),
    role: req.user!.role,
    sessionId: req.sessionId ?? 'socket',
  });
  res.json({
    success: true,
    data: { socketToken },
    requestId: req.requestId,
  });
}
