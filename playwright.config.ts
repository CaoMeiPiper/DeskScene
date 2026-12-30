import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/ui',
  testMatch: '**/*.e2e.ts',
  workers: 1,
  timeout: 25000,
  expect: { timeout: 4500 },
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:1472',
    colorScheme: 'light',
    viewport: { width: 1280, height: 836 },
    channel: process.env.DESKSCENE_TEST_BROWSER || undefined,
    screenshot: 'only-on-failure',
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  },
  webServer: {
    command: 'npm run preview -- --port 1472 --strictPort',
    url: 'http://127.0.0.1:1472',
    reuseExistingServer: false,
  },
})
