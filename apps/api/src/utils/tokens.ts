import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ACCESS_TOKEN_TTL_SECONDS } from './cookies.js';

export interface AccessTokenPayload {
  sub: string;
  role: 'user' | 'admin';
  sessionId: string;
  type: 'access' | 'socket';
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'connectly-api',
    audience: 'connectly-web',
  });
}

export function signSocketToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'socket' }, env.JWT_ACCESS_SECRET, {
    expiresIn: 120, // 2 minutes
    issuer: 'connectly-api',
    audience: 'connectly-web',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'connectly-api',
    audience: 'connectly-web',
  });

  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'access') {
    throw new Error('Invalid token payload');
  }

  return decoded as AccessTokenPayload;
}

export function verifySocketOrAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'connectly-api',
    audience: 'connectly-web',
  });

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    (decoded.type !== 'access' && decoded.type !== 'socket')
  ) {
    throw new Error('Invalid token payload');
  }

  return decoded as AccessTokenPayload;
}
