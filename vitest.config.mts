import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// Di Windows, folder "c:\..." (huruf kecil, misalnya dari terminal VS Code) membuat Vitest memuat
// modulnya dua kali lalu gagal menemukan runner. Root dengan huruf drive kapital mencegahnya.
const root = import.meta.dirname.replace(/^[a-z]:/, (d) => d.toUpperCase())

export default defineConfig({
  root,
  resolve: { alias: { '@shared': resolve(root, 'src/shared') } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
})
