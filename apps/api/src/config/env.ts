import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load local .env files if present in non-test environments (never overrides already-set process.env)
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  SERVE_WEB_DIST: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'none', 'strict']).optional(),
  COOKIE_DOMAIN: z.string().optional().default(''),
  RENDER_EXTERNAL_URL: z.string().optional().default(''),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/connectly'),
  USE_IN_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default('dev_only_session_secret_change_in_production_12345'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev_only_jwt_access_secret_change_in_production_12345'),
  LIVEKIT_URL: z.string().optional().default(''),
  LIVEKIT_API_KEY: z.string().optional().default(''),
  LIVEKIT_API_SECRET: z.string().optional().default(''),
  MAX_GROUP_PARTICIPANTS: z.coerce.number().int().min(2).max(50).default(8),
  CALL_RING_TIMEOUT_MS: z.coerce.number().int().min(5000).max(180000).default(45000),
  CALL_HISTORY_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
  EMAIL_FROM: z.string().optional().default(''),
  EMAIL_PROVIDER_API_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  if (
    raw.SESSION_SECRET.startsWith('dev_only_') ||
    raw.JWT_ACCESS_SECRET.startsWith('dev_only_')
  ) {
    throw new Error(
      'Production environment requires explicit SESSION_SECRET and JWT_ACCESS_SECRET values.',
    );
  }
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

const originSet = new Set(
  raw.CLIENT_ORIGIN.split(',')
    .map(normalizeOrigin)
    .filter(Boolean),
);

if (raw.RENDER_EXTERNAL_URL.trim()) {
  try {
    originSet.add(new URL(raw.RENDER_EXTERNAL_URL.trim()).origin);
  } catch {
    // Ignore malformed RENDER_EXTERNAL_URL
  }
}

export const allowedOrigins = Array.from(originSet);

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  bcryptRounds: raw.NODE_ENV === 'test' ? 6 : 12,
  isLiveKitConfigured: Boolean(
    raw.LIVEKIT_URL.trim() && raw.LIVEKIT_API_KEY.trim() && raw.LIVEKIT_API_SECRET.trim(),
  ),
};
