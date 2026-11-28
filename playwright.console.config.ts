import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/console',
  use: {
    baseURL: 'http://127.0.0.1:4185',
    launchOptions: { executablePath: process.env.CONSOLE_CHROMIUM_PATH },
  },
  webServer: {
    command: 'python -m http.server 4185 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4185/dist-test-console/',
  },
})
