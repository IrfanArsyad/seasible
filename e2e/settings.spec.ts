import { expect, openPage, test } from './fixtures'

test('setelan Telegram dan latar belakang tersimpan, isian tetap ada saat pindah tab', async ({
  page
}) => {
  await openPage(page, 'Settings')
  await page.getByRole('tab', { name: 'Notifikasi' }).click()
  await page.getByText('Kirim juga ke Telegram', { exact: true }).click()
  await expect(page.getByLabel('Token bot')).toBeVisible()
  await page.getByLabel('Chat ID').fill('123456789')
  await page.getByRole('tab', { name: 'Umum' }).click()
  await page.getByText('Jalankan saat komputer menyala', { exact: true }).click()
  await expect(page.getByText('Ada perubahan yang belum disimpan')).toBeVisible()
  await page.getByRole('button', { name: 'Simpan pengaturan' }).click()
  await expect(page.getByText('Pengaturan disimpan.')).toBeVisible()
  await expect(page.getByText('Ada perubahan yang belum disimpan')).toBeHidden()

  const saved = await page.evaluate(() => window.api.settings.get())
  expect(saved.alerts.telegram).toMatchObject({ enabled: true, chatId: '123456789' })
  expect(saved.background).toEqual({ runInBackground: true, startAtLogin: true })
  expect(saved.hasTelegramToken).toBe(false)
})

test('chat ID yang salah ditolak dengan pesan jelas', async ({ page }) => {
  await openPage(page, 'Settings')
  await page.getByRole('tab', { name: 'Notifikasi' }).click()
  await page.getByText('Kirim juga ke Telegram', { exact: true }).click()
  await page.getByLabel('Chat ID').fill('bukan chat')
  await page.getByRole('button', { name: 'Simpan pengaturan' }).click()
  await expect(page.getByText(/Chat ID Telegram berupa angka/)).toBeVisible()
})
