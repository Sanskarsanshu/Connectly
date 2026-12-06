import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

console.log('[dev:memory] Starting Connectly API (ephemeral in-memory MongoDB) + Web dev server...');

const children = [
  spawn('pnpm', ['--filter', '@connectly/api', 'dev'], {
    cwd: rootDir,
    stdio: ['pipe', 'inherit', 'inherit'],
    shell: true,
    env: { ...process.env, USE_IN_MEMORY_DB: 'true' },
  }),
  spawn('pnpm', ['--filter', '@connectly/web', 'dev'], {
    cwd: rootDir,
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
    env: { ...process.env },
  }),
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const child of children) {
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[dev:memory] Child process exited with code ${code}`);
      shutdown('SIGTERM');
    }
  });
}
