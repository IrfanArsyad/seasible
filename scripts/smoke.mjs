import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'

/**
 * Buka aplikasi hasil build (bukan kode sumber) dan pastikan jendelanya tampil. Dipakai saat
 * rilis, karena paket yang rusak atau ditolak sistem operasi tidak terlihat dari tes biasa.
 *
 *   node scripts/smoke.mjs <file aplikasi> [arsitektur] [screenshot.png]
 */
const [executablePath, arch, screenshot] = process.argv.slice(2)
const home = mkdtempSync(join(tmpdir(), 'seasible-smoke-'))
const app = await electron.launch({
  executablePath,
  args: [`--user-data-dir=${join(home, 'data')}`, '--use-mock-keychain'],
  env: { ...process.env, SEASIBLE_ALLOW_MULTI: '1', HOME: home, USERPROFILE: home },
  timeout: 90_000
})
try {
  const page = await app.firstWindow({ timeout: 90_000 })
  await page.locator('nav').waitFor({ timeout: 60_000 })
  if (screenshot) await page.screenshot({ path: screenshot })
  const info = await app.evaluate(({ app }) => ({
    version: app.getVersion(),
    packaged: app.isPackaged,
    arch: process.arch
  }))
  console.log(`Terbuka: ${JSON.stringify(info)}`)
  if (!info.packaged) throw new Error('Yang terbuka bukan aplikasi hasil build')
  if (arch && info.arch !== arch) throw new Error(`Arsitektur ${info.arch}, seharusnya ${arch}`)
} finally {
  await app.close()
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
