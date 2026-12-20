import { defineConfig, devices } from '@playwright/test';

/**
 * E2E на Firebase Emulator Suite. Запуск: npm run test:e2e
 * (емулятори піднімає `firebase emulators:exec`, dev-сервер — webServer нижче).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'off',
    locale: 'uk-UA',
    timezoneId: 'Europe/Kyiv',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }, testMatch: /a11y|desktop/ },
  ],
  webServer: {
    command: 'npx vite --mode emulator',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
