import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

let memoryServer: { stop: () => Promise<boolean> } | null = null;

export async function connectDatabase(overrideUri?: string): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  let uri = overrideUri ?? env.MONGODB_URI;

  if (!overrideUri && env.USE_IN_MEMORY_DB) {
    if (env.isProduction) {
      throw new Error('USE_IN_MEMORY_DB cannot be enabled in production.');
    }
    const { MongoMemoryServer } = await import('mongodb-memory-server');

    const devDbDir = path.join(repoRoot, '.tmp-mongo', 'dev-data');
    fs.mkdirSync(devDbDir, { recursive: true });

    const cachedBinaryDir = path.join(repoRoot, 'node_modules', '.cache', 'mongodb-memory-server');
    const hasWorkspaceBinary = fs.existsSync(cachedBinaryDir);

    const server = await MongoMemoryServer.create({
      instance: { dbPath: devDbDir },
      ...(hasWorkspaceBinary ? { binary: { downloadDir: cachedBinaryDir } } : {}),
    });
    memoryServer = server;
    uri = server.getUri('connectly');
    logger.warn(
      '========================================================================\n' +
        'RUNNING WITH LOCAL DEV MONGODB (USE_IN_MEMORY_DB=true).\n' +
        'Data is stored locally in .tmp-mongo/dev-data so it survives dev reloads.\n' +
        '========================================================================',
    );
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  logger.info('Connected to MongoDB');
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
