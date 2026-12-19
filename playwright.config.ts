import { defineConfig } from '@playwright/test'

/**
 * Tes end-to-end: menjalankan aplikasi Electron hasil build (folder out/) dengan folder data
 * sementara, lalu mengoperasikannya seperti pengguna. Jalankan dengan `npm run test:e2e`.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Satu aplikasi Electron per tes; dijalankan berurutan supaya tidak saling berebut jendela.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { trace: 'retain-on-failure' },
  outputDir: 'test-results'
})
