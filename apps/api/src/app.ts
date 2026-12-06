import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { allowedOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { csrfProtection } from './middleware/csrf.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { authRouter } from './modules/auth/authRoutes.js';
import { callsRouter } from './modules/calls/callRoutes.js';
import { webhookRouter } from './modules/calls/webhookRoutes.js';
import { chatRouter } from './modules/chat/chatRoutes.js';
import { blocksRouter } from './modules/contacts/blocksRoutes.js';
import { contactsRouter } from './modules/contacts/contactsRoutes.js';
import { usersRouter } from './modules/users/usersRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          connectSrc: ["'self'", 'https:', 'wss:', 'ws:'],
          imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
          mediaSrc: ["'self'", 'blob:'],
          workerSrc: ["'self'", 'blob:'],
          styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
          scriptSrc: ["'self'"],
        },
      },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow non-browser / same-origin requests without Origin header
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new AppError(403, 'FORBIDDEN_ORIGIN', 'Origin not allowed by CORS'));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
    }),
  );

  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId,
      autoLogging: !env.isTest,
    }),
  );

  // LiveKit webhooks require raw body for HMAC signature verification before express.json()
  app.use(
    '/api/v1/webhooks',
    express.raw({ type: '*/*', limit: '256kb' }),
    webhookRouter,
  );

  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  app.use(csrfProtection);

  app.get('/api/v1/health', (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      data: {
        status: dbConnected ? 'ok' : 'degraded',
        database: dbConnected ? 'connected' : 'disconnected',
        mediaConfigured: env.isLiveKitConfigured,
        uptimeSeconds: Math.round(process.uptime()),
      },
      requestId: req.requestId,
    });
  });

  // OpenAPI / Swagger docs if docs/openapi.yaml exists
  const openApiPath = path.resolve(__dirname, '../../../docs/openapi.yaml');
  if (fs.existsSync(openApiPath)) {
    try {
      const spec = YAML.parse(fs.readFileSync(openApiPath, 'utf8'));
      app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
    } catch (err) {
      logger.warn({ err }, 'Could not load OpenAPI spec for /api/docs');
    }
  }

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/contacts', contactsRouter);
  app.use('/api/v1/blocks', blocksRouter);
  app.use('/api/v1/calls', callsRouter);
  app.use('/api/v1/chat', chatRouter);

  const webDistPath = path.resolve(__dirname, '../../web/dist');
  const webIndexHtml = path.join(webDistPath, 'index.html');
  if (env.SERVE_WEB_DIST && fs.existsSync(webIndexHtml)) {
    app.use(express.static(webDistPath, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(webIndexHtml);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'connectly-api',
        status: 'ok',
        health: '/api/v1/health',
        docs: '/api/docs',
      });
    });
  }

  app.use((req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
  });

  app.use(errorHandler);

  return app;
}
