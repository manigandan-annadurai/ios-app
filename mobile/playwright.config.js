import { defineConfig } from '@playwright/test'

// Tests the built app at iPhone size in the installed Chrome. SQLite runs in the page here; on a phone it is the native library.
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 40_000, expect: { timeout: 7000 }, reporter: 'list', outputDir: '../test-results/mobile',
  use: { baseURL: 'http://localhost:5190', channel: process.env.PW_CHANNEL || 'chrome', timezoneId: 'Asia/Kolkata', locale: 'en-IN', viewport: { width: 390, height: 844 }, hasTouch: true, trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --port 5190 --strictPort', url: 'http://localhost:5190' }
})
