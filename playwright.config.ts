import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4317/stratgrid/',
    serviceWorkers: 'block',
    launchOptions: process.env.STRATGRID_CHROMIUM ? { executablePath: process.env.STRATGRID_CHROMIUM } : {},
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Europe/Prague',
  },
  webServer: {
    command: 'python scripts/serve_pages.py',
    url: 'http://127.0.0.1:4317/stratgrid/',
    timeout: 10_000,
    reuseExistingServer: false,
  },
})
