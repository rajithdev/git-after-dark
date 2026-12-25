import { defineConfig, devices } from '@playwright/test';

const port = 4199;
export default defineConfig({
  testDir: 'test/browser', testMatch: '*.spec.mjs', fullyParallel: true, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0, workers: process.env.CI ? 2 : '50%',
  timeout: 40000, expect: { timeout: 8000 }, reporter: process.env.CI ? [['github'], ['list']] : [['dot']],
  use: { baseURL: process.env.SITE || `http://localhost:${port}/`, trace: 'retain-on-failure' },
  webServer: process.env.SITE ? undefined : { command: 'node scripts/serve.mjs', url: `http://localhost:${port}/`, env: { PORT: String(port) }, reuseExistingServer: false },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1366, height: 768 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1366, height: 768 } } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } }
  ]
});
