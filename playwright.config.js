import { defineConfig } from '@playwright/test'

// Uses the Chrome already installed. Set PW_CHANNEL=msedge for Edge, or PW_CHANNEL=chromium after `npx playwright install chromium`.
// E2E_PROD=1 tests the built client served by the API instead of the dev servers.
const prod = process.env.E2E_PROD === '1'
const apiPort = 5055
const webPort = prod ? apiPort : 5188
const env = { MONGODB_URI: process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/ledgerly_e2e', PORT: String(apiPort), NODE_ENV: prod ? 'production' : 'development' }
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 45_000, expect: { timeout: 10_000 }, reporter: 'list', globalSetup: './e2e/setup.js',
  use: { baseURL: `http://localhost:${webPort}`, channel: process.env.PW_CHANNEL || 'chrome', timezoneId: 'Asia/Kolkata', locale: 'en-IN', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node src/index.js', cwd: 'server', env, url: `http://127.0.0.1:${apiPort}/api/health` },
    ...(prod ? [] : [{ command: `npx vite --port ${webPort} --strictPort`, cwd: 'client', env: { API_TARGET: `http://127.0.0.1:${apiPort}` }, url: `http://localhost:${webPort}` }])
  ]
})
