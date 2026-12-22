import { expect, openPage, test } from './fixtures'

test('dropdown panjang bisa dicari dengan mengetik, lalu dipilih dengan Enter', async ({
  page
}) => {
  await openPage(page, 'Settings')
  await page.getByRole('tab', { name: 'Notifikasi' }).click()
  await page.getByRole('combobox', { name: 'Cek' }).click()
  const search = page.getByRole('textbox', { name: 'Cari pilihan' })
  await expect(search).toBeFocused()
  await search.fill('30')
  await expect(page.getByRole('option', { name: 'Setiap 30 menit' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Setiap 5 menit' })).toBeHidden()
  await search.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Cek' })).toHaveText(/Setiap 30 menit/)

  // Panah bawah memindah sorotan ke hasil berikutnya, Enter memilihnya.
  await page.getByRole('combobox', { name: 'Cek' }).click()
  await page.getByRole('textbox', { name: 'Cari pilihan' }).fill('setiap')
  await page.getByRole('textbox', { name: 'Cari pilihan' }).press('ArrowDown')
  await page.getByRole('textbox', { name: 'Cari pilihan' }).press('Enter')
  await expect(page.getByRole('combobox', { name: 'Cek' })).toHaveText(/Setiap 5 menit/)
})

test('perintah siap pakai bisa dicari dan dipilih dari saran', async ({ page }) => {
  await openPage(page, 'Perintah')
  const picker = page.getByRole('combobox', { name: 'Cari perintah siap pakai' })
  await picker.fill('docker disk')
  const option = page.getByRole('option', { name: /Disk Docker/ })
  await expect(option).toBeVisible()
  await expect(page.getByRole('option', { name: /Port terbuka/ })).toBeHidden()
  await picker.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Perintah', exact: true })).toHaveValue(
    'docker system df'
  )
})
