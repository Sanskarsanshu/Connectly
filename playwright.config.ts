import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @connectly/api start',
      port: 4000,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        PORT: '4000',
        CLIENT_ORIGIN: 'http://localhost:5173',
        USE_IN_MEMORY_DB: 'true',
      },
    },
    {
      command: 'pnpm --filter @connectly/web dev',
      port: 5173,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
