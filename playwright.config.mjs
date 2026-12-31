import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  testMatch: 'reading.spec.mjs',
  workers: 1,
  outputDir: 'node_modules/.cache/ipds-reading',
  use: {
    baseURL: 'http://127.0.0.1:5197/ipds/',
    channel: 'chrome',
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  webServer: {
    reuseExistingServer: true,
    command: 'node tests/reading-server.mjs',
    url: 'http://127.0.0.1:5197/ipds/',
  },
});
