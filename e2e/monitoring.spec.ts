import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

test.describe('Monitoring', () => {
  test.skip(!hasTestShell, 'butuh sh (Git Bash di Windows)')

  let server: TestServer
  let dir: string

  test.beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'seasible-monitoring-'))
    mkdirSync(join(dir, 'home'))
    server = await startTestServer(join(dir, 'bin'), Infinity, join(dir, 'home'))
    const state = posixPath(dir)
    // Perintah tiruan: update baru terpasang setelah `upgrade`, dan ufw belum menyala.
    const shims: Record<string, string> = {
      apt: `[ -f "$S/baru" ] || printf 'Listing...\\nlibssl3/jammy-security 2 amd64 [upgradable from: 1]\\n'`,
      'apt-get': `echo "$*" >>"$S/apt.log"
case "$*" in
  -s*) if [ -f "$S/baru" ]; then echo '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'
       else printf 'Inst libssl3 [1] (2 Ubuntu:22.04/jammy-security [amd64])\\n1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\\n'; fi;;
  *update) echo 'Hit:1 http://contoh stable InRelease';;
  *upgrade) echo 'Setting up libssl3 (2)'; sleep 2; touch "$S/baru"; echo '1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.';;
esac`,
      dpkg: '',
      ufw: `echo 'Status: inactive'`
    }
    for (const [name, body] of Object.entries(shims)) {
      writeFileSync(join(dir, 'bin', name), `#!/bin/sh\nS='${state}'\n${body}\n`)
      chmodSync(join(dir, 'bin', name), 0o755)
    }
  })

  // Ukuran jendela terkecil: panel yang tergencet atau terpotong langsung ketahuan.
  test.beforeEach(async ({ app, page }) => {
    await app.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows()
      window.setSize(...(window.getMinimumSize() as [number, number]))
    })
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThan(1000)
  })

  test.afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  /** Tambah server uji lalu buka detailnya di Monitoring. */
  async function openDetail(page: Page, name: string): Promise<Locator> {
    await page.evaluate(
      async ([name, port]) =>
        void (await window.api.inventory.saveHost({
          name,
          address: '127.0.0.1',
          port,
          user: 'deploy',
          authMethod: 'password',
          password: 'benar'
        } as Parameters<typeof window.api.inventory.saveHost>[0])),
      [name, server.port] as const
    )
    await page.reload()
    await openPage(page, 'Monitoring')
    await page.getByRole('button', { name: `Detail ${name}` }).click()
    return page.getByRole('dialog', { name })
  }

  test('Perbarui paket langsung berjalan di server, dari satu tombol Perbaiki', async ({
    page,
    errors
  }) => {
    const sheet = await openDetail(page, 'uji-update')
    await sheet.getByRole('tab', { name: 'Keamanan' }).click()

    await expect(
      sheet.getByText('1 paket bisa diperbarui, 1 di antaranya update keamanan.')
    ).toBeVisible()
    // Baris yang bisa diperbaiki membuka pilihan yang sama, tanpa tombol sendiri-sendiri.
    await sheet.getByRole('button', { name: /^Firewall/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Perbaiki uji-update' })
    await expect(dialog.getByRole('checkbox', { name: /firewall/ })).toBeChecked()
    await expect(dialog.getByRole('checkbox', { name: /Perbarui paket/ })).not.toBeChecked()
    await dialog.getByRole('button', { name: 'Batal' }).click()

    await sheet.getByRole('button', { name: 'Perbaiki', exact: true }).click()
    await expect(dialog.getByRole('checkbox', { name: /Perbarui paket/ })).toBeChecked()
    await expect(dialog.getByRole('checkbox', { name: /firewall/ })).not.toBeChecked()
    // fail2ban juga aman sehingga ikut tercentang; di sini cukup updatenya.
    await dialog.getByRole('checkbox', { name: /fail2ban/ }).uncheck()
    await dialog.getByRole('button', { name: 'Jalankan' }).click()

    const progress = sheet.getByRole('region', { name: 'Perbaikan' })
    await expect(progress.getByText('Setting up libssl3 (2)')).toBeVisible({ timeout: 15_000 })
    // Panelnya muncul di atas daftar yang sudah tergulir, jadi harus dibawa ke layar.
    await expect(progress.getByText('Sedang dikerjakan di server…')).toBeInViewport()
    // Selesai saat tab lain terbuka: hasilnya tetap ada, dan pemeriksaannya tidak memakai data lama.
    await sheet.getByRole('tab', { name: 'Ringkasan' }).click()
    await expect(progress).toBeHidden()
    await expect(page.getByText('uji-update: perbaikan selesai')).toBeVisible({ timeout: 15_000 })
    await sheet.getByRole('tab', { name: 'Keamanan' }).click()
    await expect(progress.getByText('Perbaikan selesai')).toBeInViewport()
    await expect(progress.getByText('1 paket terpasang.')).toBeVisible()
    // Pemeriksaan diulang sendiri, dan tidak pindah ke halaman Perintah.
    await expect(sheet.getByText('Semua paket sudah terbaru.')).toBeVisible({ timeout: 15_000 })
    expect(readFileSync(join(dir, 'apt.log'), 'utf8').match(/^-q .* upgrade$/gm)).toHaveLength(1)
    await progress.getByRole('button', { name: 'Tutup' }).click()
    await expect(progress).toBeHidden()
    expect(errors).toEqual([])
  })

  test('Pindah halaman tidak membuka ulang koneksi, dan halaman yang diam tidak terus menggambar', async ({
    page,
    errors
  }) => {
    await openDetail(page, 'uji-pindah')
    await page.keyboard.press('Escape')
    const card = page.getByRole('article').getByText('Online', { exact: true })
    await expect(card).toBeVisible({ timeout: 20_000 })

    const before = server.connections()
    await openPage(page, 'Settings')
    await openPage(page, 'Dashboard')
    await expect(page.getByText('Online', { exact: true })).toBeVisible()
    await openPage(page, 'Monitoring')
    await expect(card).toBeVisible()
    // Tunggu sampai data baru benar-benar diambil lagi lewat koneksi yang sama.
    const updated = page.getByText(/\d{2}\.\d{2}\.\d{2}/).first()
    const time = await updated.textContent()
    await expect(updated).not.toHaveText(time ?? '', { timeout: 15_000 })
    expect(server.connections()).toBe(before)

    // Animasi tanpa akhir membuat GPU bekerja terus walau tidak ada yang berubah.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length
        )
      )
      .toBe(0)
    expect(errors).toEqual([])
  })

  test('Penyimpanan: klik disk untuk analisa, bersihkan beberapa hal sekaligus', async ({
    app,
    page
  }) => {
    // Hasil analisa dibuat di sini; memindai disk sungguhan terlalu lama untuk tes.
    await app.evaluate(({ ipcMain }) => {
      type Handler = (...args: unknown[]) => unknown
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })
        ._invokeHandlers
      const answer = (channel: string, make: Handler): void =>
        void handlers.set(channel, async (_event, ...args) => ({ ok: true, data: make(...args) }))
      const state = globalThis as unknown as { cleaned: string[] }
      state.cleaned = []
      const collectedAt = new Date().toISOString()
      const gb = 1024 * 1024
      const fs = (mount: string, device: string, usedKb: number): object => ({
        mount,
        device,
        type: 'ext4',
        sizeKb: 40 * gb,
        usedKb,
        inodePercent: 12
      })
      answer('monitoring:inspect', () => ({
        section: 'storage',
        collectedAt,
        root: true,
        filesystems: [fs('/', '/dev/sda1', 36 * gb), fs('/data', '/dev/sdb1', 9 * gb)],
        blockDevices: ''
      }))
      answer('monitoring:disk-browse', (_host, path) => ({
        path,
        totalKb: 34 * gb,
        entries: [{ path: '/var', sizeKb: 20 * gb, kind: 'dir' }],
        root: true
      }))
      answer('monitoring:disk-analyze', (_host, mount) => ({
        mount,
        device: '/dev/sda1',
        sizeKb: 40 * gb,
        usedKb: 36 * gb,
        root: true,
        hogs: [
          {
            id: 'journal',
            label: 'Journal',
            path: '/var/log/journal',
            sizeKb: 3 * gb,
            hint: 'Log',
            cleanup: 'journal'
          },
          {
            id: 'docker',
            label: 'Docker',
            path: '/var/lib/docker',
            sizeKb: 9 * gb,
            hint: 'Image',
            cleanup: 'docker'
          },
          {
            id: 'apt',
            label: 'Cache apt',
            path: '/var/cache/apt',
            sizeKb: gb,
            hint: 'File .deb',
            cleanup: 'apt'
          },
          { id: 'mysql', label: 'MySQL', path: '/var/lib/mysql', sizeKb: 4 * gb, hint: 'Data' }
        ],
        largeFiles: [],
        deleted: [1, 2, 3, 4].map((n) => ({
          path: `/var/log/app/lama-${n}.log`,
          sizeKb: gb,
          pid: 900,
          process: 'node',
          unit: 'app.service'
        }))
      }))
      answer('monitoring:disk-cleanup', (_host, _mount, action) => {
        state.cleaned.push(String(action))
        return { ok: true, message: `${action} selesai`, output: '' }
      })
    })

    const sheet = await openDetail(page, 'uji-disk')
    await sheet.getByRole('tab', { name: 'Penyimpanan' }).click()
    await sheet.getByTitle('Analisa /', { exact: true }).click()
    // Satu proses yang memegang banyak file cukup satu tombol, begitu juga pembersihan.
    await expect(sheet.getByText('+1 file lagi')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Restart' })).toHaveCount(1)
    await expect(sheet.getByRole('button', { name: 'Bersihkan' })).toHaveCount(1)
    await sheet.getByRole('button', { name: 'Bersihkan' }).click()

    const dialog = page.getByRole('dialog', { name: 'Bersihkan disk /' })
    await expect(dialog.getByRole('checkbox', { name: /Docker/ })).not.toBeChecked()
    await dialog.getByRole('button', { name: 'Bersihkan' }).click()
    await expect
      .poll(() => app.evaluate(() => (globalThis as unknown as { cleaned: string[] }).cleaned))
      .toEqual(['journal', 'apt'])
  })
})
