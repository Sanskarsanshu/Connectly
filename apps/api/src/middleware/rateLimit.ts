import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function makeLimiter(windowMs: number, max: number, code: string, message: string) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: { code, message },
        requestId: req.requestId,
      });
    },
  });
}

export const authRateLimiter = makeLimiter(
  15 * 60 * 1000,
  30,
  'RATE_LIMITED',
  'Too many authentication attempts. Please wait a few minutes and try again.',
);

export const searchRateLimiter = makeLimiter(
  60 * 1000,
  40,
  'RATE_LIMITED',
  'Too many search requests. Please slow down.',
);

export const contactRateLimiter = makeLimiter(
  60 * 1000,
  30,
  'RATE_LIMITED',
  'Too many contact actions. Please wait a moment.',
);

export const callRateLimiter = makeLimiter(
  60 * 1000,
  30,
  'RATE_LIMITED',
  'Too many call requests. Please wait a moment.',
);

export const tokenRateLimiter = makeLimiter(
  60 * 1000,
  40,
  'RATE_LIMITED',
  'Too many media token requests. Please wait a moment.',
);

export const chatRateLimiter = makeLimiter(
  60 * 1000,
  60,
  'RATE_LIMITED',
  'You are sending messages too quickly. Please wait a moment.',
);
