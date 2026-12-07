import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test/e2e',
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://127.0.0.1:13000',
    trace: 'retain-on-failure',
  },
});
