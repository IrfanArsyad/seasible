import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  hasTestShell,
  posixPath,
  startTestServer,
  type TestServer
} from '../src/main/files/ssh-test-server'
import type { Locator, Page } from '@playwright/test'
import { expect, openPage, test } from './fixtures'

const PHP = [
  '<?php',
  '$port = 80;',
  '$cek = $port;',
  'function url($port) {',
  '    return $port;',
  '}',
  ''
].join('\n')

test.describe('File Manager', () => {
  test.skip(!hasTestShell, 'butuh sh (Git Bash di Windows)')

  let server: TestServer
  let dir: string

  test.beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'seasible-files-'))
    mkdirSync(join(dir, 'www'))
    writeFileSync(join(dir, 'www', 'site.conf'), 'listen 80;\r\n')
    writeFileSync(join(dir, 'kirim.txt'), 'dari komputer ini')
    writeFileSync(join(dir, 'www', 'app.php'), PHP)
    server = await startTestServer()
  })

  test.afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const row = (page: Page, name: string): Locator => page.getByRole('row').filter({ hasText: name })

  /** Tambah server uji lalu buka folder `www` di menu File. */
  async function openWww(page: Page): Promise<{ hostId: string; www: string }> {
    const www = posixPath(join(dir, 'www'))
    const hostId = await page.evaluate(
      async (port) =>
        (
          await window.api.inventory.saveHost({
            name: 'uji-file',
            address: '127.0.0.1',
            port,
            user: 'deploy',
            authMethod: 'password',
            password: 'benar'
          } as Parameters<typeof window.api.inventory.saveHost>[0])
        ).id,
      server.port
    )
    await page.reload()
    await openPage(page, 'File')
    await expect(page.getByText('Sebagai', { exact: false }).last()).toBeVisible()
    await page.getByRole('button', { name: 'Ketik path' }).last().click()
    await page.getByLabel('Path folder').fill(www)
    await page.getByLabel('Path folder').press('Enter')
    await expect(row(page, 'site.conf')).toBeVisible()
    return { hostId, www }
  }

  test('jelajah, sunting, unggah, buat folder, dan hapus', async ({ page, errors }) => {
    const { hostId, www } = await openWww(page)

    // Sunting: baris CRLF tetap CRLF.
    await row(page, 'site.conf').dblclick()
    await page.locator('[role=dialog] .cm-content').click()
    await page.keyboard.press('Control+Home')
    await page.keyboard.type('# uji ')
    await page.getByRole('button', { name: 'Simpan ke server' }).click()
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'site.conf'), 'utf8'))
      .toBe('# uji listen 80;\r\n')
    await page.getByRole('button', { name: 'Tutup' }).last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Unggahan yang selesai langsung muncul di daftar.
    await page.evaluate(
      ([id, local, remoteDir]) =>
        window.api.files.upload({ hostId: id, localPaths: [local], remoteDir }),
      [hostId, join(dir, 'kirim.txt'), www]
    )
    await expect(row(page, 'kirim.txt')).toBeVisible()

    await page.getByRole('button', { name: 'Folder baru' }).click()
    await page.getByLabel('Nama folder').fill('rilis')
    await page.getByRole('button', { name: 'Buat folder' }).click()
    await expect(row(page, 'rilis')).toBeVisible()

    await row(page, 'kirim.txt').click()
    await page.keyboard.press('Delete')
    await page.getByRole('button', { name: 'Hapus permanen' }).click()
    await expect(row(page, 'kirim.txt')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('editor file memakai shortcut Sublime', async ({ page, errors }) => {
    await openWww(page)
    await row(page, 'app.php').dblclick()
    const dialog = page.getByRole('dialog')
    const lines = dialog.locator('.cm-line')
    const press = async (...keys: string[]): Promise<void> => {
      for (const key of keys) await page.keyboard.press(key)
    }
    // Langsung bisa diketik, jenis file dikenali dan diwarnai.
    await expect(dialog.locator('.cm-content')).toBeFocused()
    await expect(dialog.getByText('PHP', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Baris 1, Kolom 1')).toBeVisible()
    await expect(dialog.getByText('Spasi: 4')).toBeVisible()

    // Ctrl+D berulang: tiga dari empat `port` diganti sekaligus.
    await press('Control+g')
    await page.keyboard.type('2')
    await press('Enter', 'ArrowRight', 'Control+d', 'Control+d', 'Control+d')
    await expect(dialog.getByText('3 kursor')).toBeVisible()
    await page.keyboard.type('p')
    await expect(lines.nth(1)).toHaveText('$p = 80;')
    await expect(lines.nth(2)).toHaveText('$cek = $p;')
    await expect(lines.nth(3)).toHaveText('function url($p) {')
    await expect(lines.nth(4)).toHaveText('    return $port;')

    // Esc kembali ke satu kursor tanpa menutup editor.
    await press('Escape')
    await expect(dialog.getByText('3 kursor')).toHaveCount(0)
    await expect(dialog).toBeVisible()

    // Ctrl+J dan Ctrl+K milik editor, bukan panel AI atau palet perintah.
    await press('Control+Home', 'ArrowDown', 'Control+j')
    await expect(lines.nth(1)).toHaveText('$p = 80; $cek = $p;')
    await press('ArrowRight', 'Control+k', 'Control+u')
    await expect(lines.nth(1)).toHaveText('$P = 80; $cek = $p;')
    await expect(page.getByRole('dialog')).toHaveCount(1)

    await press('Control+z', 'Control+z', 'Control+Shift+ArrowDown')
    await expect(lines.nth(2)).toHaveText('$p = 80;')
    await press('Control+/')
    await expect(lines.nth(2)).toHaveText('// $p = 80;')
    // Huruf kapital: begitulah keyboard asli mengirimnya saat Shift ditekan.
    await press('Control+Shift+D')
    await expect(lines).toHaveCount(8)
    await press('Control+Shift+K')
    await expect(lines).toHaveCount(7)

    // Panel cari terbuka dengan Ctrl+H dan ditutup Esc; dialognya tetap terbuka.
    await press('Control+h')
    await expect(dialog.getByRole('textbox', { name: 'Ganti dengan' })).toBeFocused()
    await press('Escape')
    await expect(dialog.locator('.cm-search')).toHaveCount(0)
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'Shortcut' }).click()
    await expect(dialog.getByText('Pilih semua kemunculan')).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

    await dialog.locator('.cm-content').focus()
    await press('Control+s')
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'app.php'), 'utf8'))
      .toBe('<?php\n$cek = $p;\n// $p = 80;\nfunction url($p) {\n    return $port;\n}\n')
    await expect(dialog.getByText('Tersimpan', { exact: true })).toBeVisible()
    await press('Control+w')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(errors).toEqual([])
  })
})
