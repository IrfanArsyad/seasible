import type { Locator, Page } from '@playwright/test'
import { expect, openPage, test } from './fixtures'

/**
 * Tiga server tiruan di komputer ini. Port 1 selalu menolak, jadi tidak ada yang benar-benar
 * dituju.
 */
async function addHosts(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const group = await window.api.inventory.saveGroup({
      name: 'produksi',
      description: '',
      vars: {}
    })
    for (const name of ['uji-web', 'uji-api', 'uji-db']) {
      await window.api.inventory.saveHost({
        name,
        address: '127.0.0.1',
        port: 1,
        user: 'uji',
        privateKeyPath: '',
        groupIds: name === 'uji-db' ? [] : [group.id],
        vars: {},
        notes: ''
      })
    }
  })
}

const steps = (page: Page): Locator => page.locator('main ol > li')
const runButton = (page: Page): Locator =>
  page.locator('main header').getByRole('button', { name: 'Jalankan', exact: true })

test('menjalankan workflow selalu memilih server, dan hanya server itu yang dihubungi', async ({
  page,
  errors
}) => {
  await addHosts(page)
  await openPage(page, 'Workflow')
  await page.getByRole('button', { name: /Docker \+ Portainer/ }).click()
  await expect(steps(page)).toHaveCount(4)

  await runButton(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Jalankan di server mana?')).toBeVisible()
  // Belum ada yang dicentang: tidak bisa langsung berjalan di semua server.
  await expect(dialog.getByRole('button', { name: 'Pilih server dulu' })).toBeDisabled()

  await dialog.getByLabel('Semua server (3)').click()
  await expect(dialog.getByText('Ini akan berjalan di semua server aktif (3).')).toBeVisible()
  await dialog.getByLabel('Semua server (3)').click()
  await dialog.getByLabel(/^uji-web/).click()
  await dialog.getByRole('button', { name: 'Jalankan di 1 server' }).click()

  await expect(page.locator('main header').getByText('Gagal')).toBeVisible({ timeout: 30_000 })
  const run = await page.evaluate(async () => {
    const [latest] = await window.api.runs.list()
    return { limit: latest.limit, log: await window.api.runs.log(latest.id) }
  })
  expect(run.limit).toBe('uji-web')
  expect(run.log).toContain('uji-web')
  expect(run.log).not.toContain('uji-api')
  expect(run.log).not.toContain('uji-db')
  expect(errors).toEqual([])
})

test('langkah yang belum lengkap ditandai, bisa diisi, dipindah, dihapus, lalu dikembalikan', async ({
  page,
  errors
}) => {
  await addHosts(page)
  await openPage(page, 'Workflow')
  await page.getByRole('button', { name: /Web Node\.js \+ SSL/ }).click()
  await expect(steps(page)).toHaveCount(7)

  const site = steps(page).filter({ hasText: 'Situs Nginx' })
  await expect(site.getByText('Perlu diisi')).toBeVisible()

  // Jalankan belum bisa: langkah yang kurang langsung dibuka.
  await runButton(page).click()
  await site.getByLabel('Domain', { exact: true }).fill('contoh.com')
  await expect(site.getByText('Perlu diisi')).toBeHidden()
  await expect(site).toContainText('Domain: contoh.com')

  const order = (): Promise<string[]> =>
    steps(page).locator('.truncate.font-medium').allInnerTexts()
  const before = await order()
  await steps(page).nth(2).getByRole('button', { name: 'Naikkan' }).click()
  const [a, b, c, ...rest] = before
  expect(await order()).toEqual([a, c, b, ...rest])

  await steps(page)
    .nth(1)
    .getByRole('button', { name: /^Menu langkah/ })
    .click()
  await page.getByRole('menuitem', { name: 'Hapus langkah' }).click()
  await expect(steps(page)).toHaveCount(6)
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(steps(page)).toHaveCount(7)

  // Canvas menampilkan workflow yang sama; menghapus node di tengah tidak memutus alurnya.
  await page.getByRole('tab', { name: 'Canvas' }).click()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(8)
  await expect(page.locator('.svelte-flow__node').first()).toBeInViewport({ ratio: 1 })
  await page.locator('.svelte-flow__node').nth(1).click()
  await page.keyboard.press('Delete')
  await expect(page.locator('.svelte-flow__node')).toHaveCount(7)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(6)
  await page.getByRole('tab', { name: 'Langkah' }).click()
  await expect(steps(page)).toHaveCount(6)
  await expect(page.getByText('Belum tersambung')).toBeHidden()
  expect(errors).toEqual([])
})

test('memilih langkah di daftar lalu menghapus di Canvas mengenai langkah yang sama', async ({
  page,
  errors
}) => {
  await addHosts(page)
  await openPage(page, 'Workflow')
  await page.getByRole('button', { name: /Docker \+ Portainer/ }).click()
  await expect(steps(page)).toHaveCount(4)

  // Langkah terakhir yang baru ditambahkan otomatis terpilih; pilih langkah pertama dari daftar.
  const first = steps(page).first()
  const name = (await first.locator('.truncate.font-medium').innerText()).trim()
  await first.locator('button[aria-expanded]').first().click()
  await page.getByRole('tab', { name: 'Canvas' }).click()
  await expect(page.locator('.svelte-flow__node.selected')).toHaveCount(1)
  await expect(page.locator('.svelte-flow__node.selected')).toContainText(name)

  // Backspace saat mengisi inspector atau di dialog tidak menghapus node.
  const label = page.getByLabel('Nama langkah')
  await label.fill('Langkah saya')
  await label.press('Backspace')
  await expect(page.locator('.svelte-flow__node.selected')).toContainText('Langkah say')
  await runButton(page).click()
  await page.getByRole('dialog').getByRole('switch').focus()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(5)

  await page.locator('.svelte-flow__node.selected').click()
  await page.keyboard.press('Delete')
  await expect(page.locator('.svelte-flow__node')).toHaveCount(4)
  await expect(page.locator('.svelte-flow__node', { hasText: 'Langkah say' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('beberapa alur: pilih semua, server per alur, dan urungkan tidak membuang perubahan lain', async ({
  page,
  errors
}) => {
  await addHosts(page)
  await openPage(page, 'Workflow')
  await page.getByRole('button', { name: /Docker \+ Portainer/ }).click()
  await page.getByRole('button', { name: /Tambah alur untuk server lain/ }).click()
  const lanes = page.locator('[data-lane]')
  await expect(lanes).toHaveCount(2)
  await lanes.nth(1).getByRole('button', { name: 'Tambah langkah' }).click()
  await page.getByRole('dialog').getByPlaceholder(/Cari/).fill('reboot')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Reboot/ })
    .first()
    .click()
  await expect(lanes.nth(1).locator('ol > li')).toHaveCount(1)

  await runButton(page).click()
  const dialog = page.getByRole('dialog')
  const all = dialog.getByRole('checkbox', { name: 'Pilih semua' })
  await expect(all).toBeVisible()
  if ((await all.getAttribute('aria-checked')) !== 'true') await all.click()
  await expect(dialog.getByText('2 dipilih')).toBeVisible()
  await all.click()
  await expect(dialog.getByRole('button', { name: 'Pilih alur dulu' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  // Sesudah menghapus lalu mengubah hal lain, tawaran "Urungkan" hilang dan perubahannya aman.
  await lanes
    .first()
    .locator('ol > li')
    .nth(3)
    .getByRole('button', { name: /^Menu langkah/ })
    .click()
  await page.getByRole('menuitem', { name: 'Hapus langkah' }).click()
  await expect(lanes.first().locator('ol > li')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Urungkan' })).toBeVisible()
  await lanes.first().getByRole('button', { name: 'Naikkan' }).nth(1).click()
  await expect(page.getByRole('button', { name: 'Urungkan' })).toBeHidden()
  await expect(lanes.first().locator('ol > li')).toHaveCount(3)
  expect(errors).toEqual([])
})
