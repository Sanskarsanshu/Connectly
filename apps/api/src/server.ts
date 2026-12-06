import http from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startStaleCallSweeper, stopAllCallTimers } from './modules/calls/callService.js';
import { attachSocketServer } from './realtime/socketServer.js';

export function createHttpServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = attachSocketServer(server);
  return { app, server, io };
}

async function bootstrap() {
  try {
    await connectDatabase();
    const { server, io } = createHttpServer();
    startStaleCallSweeper();

    server.listen(env.PORT, env.HOST, () => {
      logger.info(
        {
          host: env.HOST,
          port: env.PORT,
          nodeEnv: env.NODE_ENV,
          serveWebDist: env.SERVE_WEB_DIST,
          mediaConfigured: env.isLiveKitConfigured,
        },
        `Connectly API listening on http://${env.HOST}:${env.PORT}`,
      );
      if (!env.isLiveKitConfigured) {
        logger.warn(
          'LiveKit credentials are not configured. Non-media features work normally; media token endpoints will return 503 MEDIA_NOT_CONFIGURED.',
        );
      }
    });

    const shutdown = async (signal: string) => {
      logger.info({ signal }, 'Shutting down gracefully...');
      stopAllCallTimers();
      io.close();
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (err) {
    logger.fatal({ err }, 'Failed to start Connectly API');
    process.exit(1);
  }
}

// Start only when invoked directly as main entrypoint
const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectExecution) {
  void bootstrap();
}
