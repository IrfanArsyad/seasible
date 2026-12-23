import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

/** Beberapa shortcut editor di Mac memakai tombol lain karena bentrok dengan milik sistem. */
const isMac = process.platform === 'darwin'

const PHP = [
  '<?php',
  '$port = 80;',
  '$cek = $port;',
  'function url($port) {',
  '    return $port;',
  '}',
  ''
].join('\n')

const EDGE = [
  '<!DOCTYPE html>',
  '<html lang="id" class="h-full">',
  '<head>',
  '  {{-- Panel internal: jangan diindeks. --}}',
  '  <meta charset="utf-8">',
  '  <title>{{ title }}</title>',
  "  @vite(['inertia/app.ts', `inertia/pages/${page.component}.vue`])",
  '  @inertiaHead()',
  '</head>',
  '</html>',
  ''
].join('\n')

const TSV = [
  'Layanan\tKategori\tKunci\tNilai\tSumber',
  'Contoh API (Laravel)\tKoneksi\tDB_PORT\t5432\t/srv/contoh/.env',
  'Redis\tKoneksi\tREDIS_HOST\tredis\t/srv/contoh/docker-compose.yml',
  'Pemantauan\tNama user\tMONITOR_USER\tcontoh\t/srv/pantau/.env',
  ''
].join('\n')

const REST = "const a = 'x'\nfunction f(...args: string[]) {}\n"

const LOG = [
  '[2026-12-23 07:55:32] production.ERROR: Koneksi gagal {"kode":500}',
  '[2026-12-23 07:55:33] production.WARNING: Lambat di /srv/app/routes/web.php',
  '[2026-12-23 07:55:34] production.INFO: Selesai dalam 120 ms dari 10.0.0.5',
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
    // File konfigurasi proyek ini sendiri: contoh TypeScript yang lengkap.
    copyFileSync(join(__dirname, '..', 'electron.vite.config.ts'), join(dir, 'www', 'config.ts'))
    writeFileSync(join(dir, 'www', 'layout.edge'), EDGE)
    writeFileSync(join(dir, 'www', 'server.tsv'), TSV)
    writeFileSync(join(dir, 'www', 'app.log'), LOG)
    writeFileSync(join(dir, 'www', 'rest.ts'), REST)
    server = await startTestServer()
  })

  test.afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const row = (page: Page, name: string): Locator => page.getByRole('row').filter({ hasText: name })

  const addHost = (page: Page, name: string, port = server.port): Promise<string> =>
    page.evaluate(
      async ([name, port]) =>
        (
          await window.api.inventory.saveHost({
            name,
            address: '127.0.0.1',
            port,
            user: 'deploy',
            authMethod: 'password',
            password: 'benar'
          } as Parameters<typeof window.api.inventory.saveHost>[0])
        ).id,
      [name, port] as const
    )

  const connectButton = (page: Page): Locator =>
    page.getByRole('button', { name: 'Hubungkan', exact: true })

  /** Tambah server uji lalu buka folder `www` di menu File. */
  async function openWww(page: Page): Promise<{ hostId: string; www: string }> {
    const www = posixPath(join(dir, 'www'))
    const hostId = await addHost(page, 'uji-file')
    await page.reload()
    await openPage(page, 'File')
    // Satu-satunya server langsung terpilih, tetapi belum dihubungi.
    await connectButton(page).click()
    await expect(page.getByText('Sebagai', { exact: false }).last()).toBeVisible()
    await page.getByRole('button', { name: 'Ketik path' }).last().click()
    await page.getByLabel('Path folder').fill(www)
    await page.getByLabel('Path folder').press('Enter')
    await expect(row(page, 'site.conf')).toBeVisible()
    return { hostId, www }
  }

  test('server baru dibuka setelah dipilih dan dihubungkan', async ({ app, page, errors }) => {
    await addHost(page, 'uji-satu')
    await addHost(page, 'uji-dua')
    await addHost(page, 'uji-mati', 1)
    await page.reload()
    // Panel status di Dashboard juga menghubungi server, jadi yang dihitung hanya permintaan
    // membuka folder dari menu File.
    await app.evaluate(({ ipcMain }) => {
      type Handler = (...args: unknown[]) => unknown
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })
        ._invokeHandlers
      const list = handlers.get('files:list')!
      const state = globalThis as unknown as { opened: number }
      state.opened = 0
      handlers.set('files:list', (...args) => {
        state.opened++
        return list(...args)
      })
    })
    const opened = (): Promise<number> =>
      app.evaluate(() => (globalThis as unknown as { opened: number }).opened)
    const choose = async (name: string): Promise<void> => {
      await page.getByRole('combobox', { name: 'Server' }).click()
      await page.getByRole('option', { name }).click()
    }
    const listed = page.getByRole('grid')
    const disconnect = page.getByRole('button', { name: 'Putuskan', exact: true })

    await openPage(page, 'File')
    await expect(page.getByText('Pilih server di kanan atas', { exact: false })).toBeVisible()
    await expect(connectButton(page)).toBeDisabled()
    await choose('uji-satu')
    await expect(page.getByText('Belum terhubung ke uji-satu')).toBeVisible()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pilih.png` })
    expect(await opened()).toBe(0)

    await connectButton(page).click()
    await expect(listed).toBeVisible()
    expect(await opened()).toBe(1)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/terhubung.png` })

    // Pindah halaman tidak memutus server yang sedang dibuka.
    await openPage(page, 'Runs')
    await openPage(page, 'File')
    await expect(listed).toBeVisible()

    // Memilih server lain menutup daftar yang lama dan tidak menghubungi yang baru.
    await choose('uji-dua')
    await expect(page.getByText('Belum terhubung ke uji-dua')).toBeVisible()
    await expect(listed).toHaveCount(0)
    expect(await opened()).toBe(2)

    await connectButton(page).click()
    await expect(listed).toBeVisible()
    // Klik ganda: klik keduanya jatuh di Hubungkan dan tidak boleh membuka server lagi.
    await disconnect.dblclick()
    await expect(page.getByText('Belum terhubung ke uji-dua')).toBeVisible()
    await expect(listed).toHaveCount(0)
    expect(await opened()).toBe(3)

    // Gagal terhubung: folder lain tetap bisa dituju, dan pilihan server tetap berlaku.
    await choose('uji-mati')
    await expect(page.getByRole('button', { name: 'Ketik path' })).toHaveCount(0)
    await connectButton(page).click()
    await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ketik path' }).last()).toBeVisible()
    await expect(connectButton(page)).toBeEnabled()
    expect(errors).toEqual([])
  })

  test('jelajah, sunting, unggah, buat folder, dan hapus', async ({ page, errors }) => {
    const { hostId, www } = await openWww(page)

    // Sunting: baris CRLF tetap CRLF.
    await row(page, 'site.conf').dblclick()
    await page.locator('[role=dialog] .cm-content').click()
    await page.keyboard.press('ControlOrMeta+Home')
    await page.keyboard.type('# uji ')
    await page.getByRole('button', { name: 'Simpan ke server' }).click()
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'site.conf'), 'utf8'))
      .toBe('# uji listen 80;\r\n')
    await expect(page.getByRole('dialog').getByText('Tersimpan', { exact: true })).toBeVisible()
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
    await press('Enter', 'ArrowRight', 'ControlOrMeta+d', 'ControlOrMeta+d', 'ControlOrMeta+d')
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
    await press('ControlOrMeta+Home', 'ArrowDown', 'ControlOrMeta+j')
    await expect(lines.nth(1)).toHaveText('$p = 80; $cek = $p;')
    await press('ArrowRight', 'ControlOrMeta+k', 'ControlOrMeta+u')
    await expect(lines.nth(1)).toHaveText('$P = 80; $cek = $p;')
    await expect(page.getByRole('dialog')).toHaveCount(1)

    await press(
      'ControlOrMeta+z',
      'ControlOrMeta+z',
      isMac ? 'Control+Meta+ArrowDown' : 'Control+Shift+ArrowDown'
    )
    await expect(lines.nth(2)).toHaveText('$p = 80;')
    await press('ControlOrMeta+/')
    await expect(lines.nth(2)).toHaveText('// $p = 80;')
    // Huruf kapital: begitulah keyboard asli mengirimnya saat Shift ditekan.
    await press('ControlOrMeta+Shift+D')
    await expect(lines).toHaveCount(8)
    await press('ControlOrMeta+Shift+K')
    await expect(lines).toHaveCount(7)

    // Panel cari terbuka dengan Ctrl+H dan ditutup Esc; dialognya tetap terbuka.
    await press(isMac ? 'Meta+Alt+f' : 'Control+h')
    await expect(dialog.getByRole('textbox', { name: 'Ganti dengan' })).toBeFocused()
    await press('Escape')
    await expect(dialog.locator('.cm-search')).toHaveCount(0)
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'Shortcut' }).click()
    await expect(dialog.getByText('Pilih semua kemunculan')).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

    await dialog.locator('.cm-content').focus()
    await press('ControlOrMeta+s')
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'app.php'), 'utf8'))
      .toBe('<?php\n$cek = $p;\n// $p = 80;\nfunction url($p) {\n    return $port;\n}\n')
    await expect(dialog.getByText('Tersimpan', { exact: true })).toBeVisible()
    // Di Mac ⌘W dari kotak cari pun harus menutup file, bukan jendela aplikasinya.
    if (isMac) await press('Meta+f')
    await press('ControlOrMeta+w')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('tampilan editor mengikuti format file', async ({ page, errors }) => {
    await openWww(page)
    const dialog = page.getByRole('dialog')
    const line = (n: number): Locator => dialog.locator('.cm-line').nth(n - 1)
    const open = async (name: string, format: string): Promise<void> => {
      await row(page, name).dblclick()
      await expect(dialog.locator('.cm-content')).toBeFocused()
      await expect(dialog.getByText(format, { exact: true })).toBeVisible()
    }
    const close = async (name: string): Promise<void> => {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
      await page.keyboard.press('ControlOrMeta+w')
      await expect(dialog).toHaveCount(0)
    }
    /** Warna huruf pertama dari `text` di sebuah baris. */
    const color = (at: Locator, text: string): Promise<string> =>
      at.evaluate((element, wanted) => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode())
          if (node.textContent?.startsWith(wanted))
            return getComputedStyle(node.parentElement!).color
        return `tidak ada: ${wanted}`
      }, text)

    // Warna Mariana, sama dengan yang ditampilkan Sublime Text untuk file ini.
    await open('config.ts', 'TypeScript')
    await expect(dialog.locator('.cm-editor').locator('..')).toHaveCSS(
      'background-color',
      'rgb(48, 56, 65)'
    )
    const pink = 'rgb(198, 149, 198)'
    const green = 'rgb(153, 199, 148)'
    const teal = 'rgb(95, 180, 180)'
    const blue = 'rgb(102, 153, 204)'
    const gray = 'rgb(166, 172, 185)'
    const text = 'rgb(216, 222, 233)'
    await expect.poll(() => color(line(1), 'import')).toBe(pink)
    expect(await color(line(1), 'resolve')).toBe(text)
    expect(await color(line(1), "'")).toBe(teal)
    expect(await color(line(1), 'node:path')).toBe(green)
    expect(await color(line(6), 'const')).toBe(pink)
    expect(await color(line(6), '=')).toBe('rgb(249, 123, 88)')
    expect(await color(line(6), '@shared')).toBe(teal)
    expect(await color(line(6), 'resolve')).toBe(blue)
    expect(await color(line(9), 'main')).toBe(text)
    expect(await color(line(9), ':')).toBe(gray)
    // Hasil cari yang sedang dipilih terbaca: teks gelap di atas jingga.
    await page.keyboard.press('ControlOrMeta+f')
    await page.keyboard.type('resolve')
    await page.keyboard.press('Enter')
    const match = dialog.locator('.cm-searchMatch-selected')
    await expect(match).toHaveCSS('background-color', 'rgb(249, 174, 88)')
    await expect(match).toHaveCSS('color', 'rgb(48, 56, 65)')
    await page.keyboard.press('Escape')
    await close('ts')

    // Kode yang sedang tidak lengkap tidak mematikan warna di sisa file.
    await open('rest.ts', 'TypeScript')
    await expect.poll(() => color(line(1), "'")).toBe(teal)
    await line(2).getByText('args', { exact: true }).dblclick()
    await page.keyboard.press('Delete')
    await expect(line(2)).toHaveText('function f(...: string[]) {}')
    expect(await color(line(1), "'")).toBe(teal)
    await page.keyboard.press('ControlOrMeta+z')
    await close('rest')

    await open('layout.edge', 'HTML')
    await expect.poll(() => color(line(2), 'html')).toBe('rgb(236, 95, 102)')
    expect(await color(line(4), '{{-- Panel')).toBe(gray)
    expect(await color(line(7), '@vite')).toBe(pink)
    await close('edge')

    // Kolom TSV sejajar, tetapi isi filenya tetap memakai tab.
    await open('server.tsv', 'TSV')
    // Layar Retina membulatkan posisi teks per setengah piksel, jadi beda di bawah 1 masih rata.
    const left = async (n: number, value: string): Promise<number> =>
      (await line(n).getByText(value, { exact: true }).boundingBox())!.x
    const aligned = async (a: [number, string], b: [number, string]): Promise<void> =>
      expect(Math.abs((await left(...a)) - (await left(...b)))).toBeLessThan(1)
    await aligned([2, 'DB_PORT'], [1, 'Kunci'])
    await aligned([3, 'REDIS_HOST'], [1, 'Kunci'])
    await aligned([4, '/srv/pantau/.env'], [1, 'Sumber'])
    // Alt+seret memilih kolom seperti yang terlihat, tanpa merusak kolom lain atau tab-nya.
    const start = (await line(2).getByText('DB_PORT', { exact: true }).boundingBox())!
    const end = (await line(4).getByText('MONITOR_USER', { exact: true }).boundingBox())!
    await page.keyboard.down('Alt')
    await page.mouse.move(start.x + 1, start.y + start.height / 2)
    await page.mouse.down()
    await page.mouse.move(end.x + end.width, end.y + end.height / 2, { steps: 4 })
    await page.mouse.up()
    await page.keyboard.up('Alt')
    await expect(dialog.getByText('3 kursor')).toBeVisible()
    await page.keyboard.type('K')
    await page.keyboard.press('ControlOrMeta+s')
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'server.tsv'), 'utf8'))
      .toBe(TSV.replace(/DB_PORT|REDIS_HOST|MONITOR_USER/g, 'K'))
    await expect(dialog.getByText('Tersimpan', { exact: true })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+z')
    await line(3).getByText('REDIS_HOST').click()
    await expect(dialog.getByText('Kolom 3: Kunci')).toBeVisible()
    await page.keyboard.press('End')
    await page.keyboard.type('.bak')
    await page.keyboard.press('ControlOrMeta+s')
    await expect
      .poll(() => readFileSync(join(dir, 'www', 'server.tsv'), 'utf8'))
      .toBe(TSV.replace('compose.yml', 'compose.yml.bak'))
    await expect(dialog.getByText('Tersimpan', { exact: true })).toBeVisible()
    await close('tsv')

    await open('app.log', 'Log')
    await expect.poll(() => color(line(1), 'production.ERROR')).toBe('rgb(236, 95, 102)')
    expect(await color(line(2), 'production.WARNING')).toBe('rgb(249, 174, 88)')
    await close('log')
    expect(errors).toEqual([])
  })
})
