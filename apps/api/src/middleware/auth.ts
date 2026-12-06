import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { ACCESS_COOKIE_NAME } from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { AppError } from './errorHandler.js';

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Session expired or invalid');
    }

    const user = await UserModel.findById(payload.sub);
    if (!user || user.status !== 'active') {
      throw new AppError(401, 'UNAUTHORIZED', 'Account is not active');
    }

    req.user = user;
    req.sessionId = payload.sessionId;
    next();
  } catch (err) {
    next(err);
  }
}
