import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

if (process.platform === 'linux') process.env.FONTCONFIG_FILE ??= fileURLToPath(new URL('./fonts.conf', import.meta.url))
process.env.STUDIO_UI_FIXTURE_ID ??= randomUUID()

const exampleURL = `http://127.0.0.1:${process.env.EXAMPLE_UI_PORT ?? 4179}`
const studioURL = `http://127.0.0.1:${process.env.STUDIO_UI_PORT ?? 4180}`

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  outputDir: '../../test-results/example-ui',
  snapshotPathTemplate: '{testDir}/snapshots/{projectName}/{arg}{ext}',
  workers: 1,
  retries: 0,
  timeout: 30000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' } },
  use: {
    baseURL: exampleURL,
    browserName: 'chromium',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'off',
    launchOptions: process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: [
    {
      command: 'node tests/ui/example-server.mjs',
      cwd: '../..',
      url: exampleURL,
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'node tests/ui/studio-server.mjs',
      cwd: '../..',
      url: studioURL,
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
})
