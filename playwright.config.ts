// Playwright — dựa trên template của skill qa-testing. Chạy: npx playwright test
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 5242);
const BASE_URL = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/.test(BASE_URL);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 45_000,
  expect: { timeout: 6_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'pixel', use: { ...devices['Pixel 7'] } },
    {
      name: 'dark-reduced-motion',
      grep: /@modes/,
      use: { ...devices['Desktop Chrome'], colorScheme: 'dark', reducedMotion: 'reduce' },
    },
  ],
  webServer: isLocal
    ? {
        command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      }
    : undefined,
});
