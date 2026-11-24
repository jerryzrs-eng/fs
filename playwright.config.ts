import { defineConfig, devices } from '@playwright/test'

const landscape = {
  viewport: { width: 956, height: 440 },
  screen: { width: 956, height: 440 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
}

export default defineConfig({
  testDir: './tests/browser',
  timeout: 65_000,
  expect: { timeout: 8_000 },
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'zh-CN',
    timezoneId: 'UTC',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'landscape-chromium',
      use: { ...devices['Pixel 7'], browserName: 'chromium', ...landscape },
    },
    {
      name: 'landscape-webkit',
      use: { ...devices['iPhone 15 Pro Max'], browserName: 'webkit', ...landscape },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
})
