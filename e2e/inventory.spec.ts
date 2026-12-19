import { expect, openPage, test } from './fixtures'

test('menambah host lewat form dan tetap ada setelah dimuat ulang', async ({ page }) => {
  await openPage(page, 'Inventory')
  await page.getByRole('button', { name: 'Tambah host' }).first().click()
  await page.getByLabel('Nama', { exact: true }).fill('uji-web')
  await page.getByLabel('Alamat', { exact: true }).fill('192.0.2.10')
  await page.getByLabel('User SSH', { exact: true }).fill('deploy')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()

  const row = page.getByRole('row').filter({ hasText: 'uji-web' })
  await expect(row).toContainText('192.0.2.10')

  await page.reload()
  await openPage(page, 'Inventory')
  await expect(page.getByRole('row').filter({ hasText: 'uji-web' })).toBeVisible()
})
