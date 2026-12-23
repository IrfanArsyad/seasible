import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// Jalankan lewat `npm test` (scripts/test.mjs): di Windows huruf drive harus kapital.
export default defineConfig({
  resolve: { alias: { '@shared': resolve(import.meta.dirname, 'src/shared') } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Tes dengan server SSH lokal menjalankan banyak proses; 5 detik bawaan terlalu ketat di CI.
    testTimeout: 30_000
  }
})
