import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.isTest ? 'silent' : env.isProduction ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.livekitToken',
      '*.refreshToken',
      '*.accessToken',
      '*.LIVEKIT_API_SECRET',
      '*.JWT_ACCESS_SECRET',
      '*.SESSION_SECRET',
    ],
    censor: '[REDACTED]',
  },
});
