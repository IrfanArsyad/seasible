import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  hasTestShell,
  posixPath,
  startTestServer,
  type TestServer
} from '../src/main/files/ssh-test-server'
import { expect, openPage, test } from './fixtures'

test.describe('File Manager', () => {
  test.skip(!hasTestShell, 'butuh sh (Git Bash di Windows)')

  let server: TestServer
  let dir: string

  test.beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'seasible-files-'))
    mkdirSync(join(dir, 'www'))
    writeFileSync(join(dir, 'www', 'site.conf'), 'listen 80;\r\n')
    writeFileSync(join(dir, 'kirim.txt'), 'dari komputer ini')
    server = await startTestServer()
  })

  test.afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  test('jelajah, sunting, unggah, buat folder, dan hapus', async ({ page, errors }) => {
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
    const row = (name: string): ReturnType<typeof page.getByRole> =>
      page.getByRole('row').filter({ hasText: name })
    await expect(row('site.conf')).toBeVisible()

    // Sunting: baris CRLF tetap CRLF.
    await row('site.conf').dblclick()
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
    await expect(row('kirim.txt')).toBeVisible()

    await page.getByRole('button', { name: 'Folder baru' }).click()
    await page.getByLabel('Nama folder').fill('rilis')
    await page.getByRole('button', { name: 'Buat folder' }).click()
    await expect(row('rilis')).toBeVisible()

    await row('kirim.txt').click()
    await page.keyboard.press('Delete')
    await page.getByRole('button', { name: 'Hapus permanen' }).click()
    await expect(row('kirim.txt')).toHaveCount(0)
    expect(errors).toEqual([])
  })
})
