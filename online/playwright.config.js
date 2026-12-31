import { defineConfig } from '@playwright/test'

// Tests the built pages in the installed Chrome, against a stand-in for Supabase's sign-in service (e2e/supabase.js) and the real cloud function (e2e/cloud-server.js).
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 3, timeout: 30_000, expect: { timeout: 7000 }, reporter: 'list', outputDir: '../test-results/online',
  use: { baseURL: 'http://localhost:5196', channel: process.env.PW_CHANNEL || 'chrome', timezoneId: 'Asia/Kolkata', locale: 'en-IN', viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' },
  // 5196 has the pages for a browser, and 5198 those inside the phone apps.
  webServer: [{ command: 'node e2e/cloud-server.js', port: 5197 }, ...[[5196, '--outDir dist/test'], [5198, '--mode phone --outDir dist/test-phone']].map(([port, build]) => ({
    command: `npx vite build ${build} && npx vite preview ${build} --port ${port} --strictPort`, url: `http://localhost:${port}`, timeout: 180_000,
    env: { VITE_SUPABASE_URL: 'http://supabase.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }
  }))]
})
