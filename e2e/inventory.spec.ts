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

test('host bisa login dengan password saja, tanpa SSH key', async ({ page }) => {
  await openPage(page, 'Inventory')
  await page.getByRole('button', { name: 'Tambah host' }).first().click()
  await page.getByLabel('Nama', { exact: true }).fill('uji-pw')
  await page.getByLabel('Alamat', { exact: true }).fill('192.0.2.20')
  await page.getByLabel('User SSH', { exact: true }).fill('deploy')

  // Folder .ssh tes kosong: form menyarankan login password.
  await page.getByRole('button', { name: 'Password', exact: true }).click()
  await expect(page.getByLabel('Private key (opsional)', { exact: true })).toHaveCount(0)

  // Tanpa password, form tidak tersimpan.
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByText('Isi password login SSH.')).toBeVisible()

  await page.getByLabel('Password SSH', { exact: true }).fill('rahasia-123')
  await expect(page.getByText('Pakai password ini juga untuk sudo')).toBeVisible()
  await expect(page.getByLabel('Password sudo', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()

  const row = page.getByRole('row').filter({ hasText: 'uji-pw' })
  await expect(row.locator('[title="Login dengan password SSH"]')).toBeVisible()

  // Dibuka lagi: password tersimpan, tidak ditampilkan, cara login tetap Password.
  await row.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Password', selected: true })).toBeVisible()
  await expect(page.getByLabel('Password SSH', { exact: true })).toHaveValue('')
})
