import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3000',
    screenshot: 'only-on-failure',
  },
  /**
   * `channel: 'chromium'` runs the full Chrome for Testing build instead of
   * the separate headless shell, which is a second ~95MB download. It belongs
   * on the Chromium projects only: the mobile project is an iPhone, so it runs
   * WebKit, and WebKit rejects the channel outright.
   */
  projects: [
    { name: 'mobile',  use: { ...devices['iPhone 13'] } },
    {
      name: 'tablet',
      use: { viewport: { width: 768, height: 1024 }, channel: 'chromium' },
    },
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 900 }, channel: 'chromium' },
    },
  ],
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
