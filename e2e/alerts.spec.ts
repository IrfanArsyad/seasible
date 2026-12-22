import { expect, openPage, test } from './fixtures'

test('server yang tidak bisa dihubungi memunculkan notifikasi dengan tombol Diagnosa AI', async ({
  page
}) => {
  await page.evaluate(async () => {
    // Port 1 di localhost selalu menolak koneksi: server dianggap tidak bisa dihubungi.
    await window.api.inventory.saveHost({
      name: 'mati',
      address: '127.0.0.1',
      port: 1,
      user: 'root',
      groupIds: [],
      vars: {},
      notes: ''
    } as never)
    await window.api.app.checkAlerts()
  })
  await expect(page.getByText('mati tidak bisa dihubungi').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Diagnosa AI' }).first()).toBeVisible()

  // Di Monitoring masalah tampil ringkas satu baris; daftarnya dibuka bila perlu.
  await openPage(page, 'Monitoring')
  const main = page.locator('main')
  await expect(main.getByText('1 masalah di 1 server')).toBeVisible()
  await expect(main.getByText('mati tidak bisa dihubungi')).toBeHidden()
  await main.getByRole('button', { name: /1 masalah di 1 server/ }).click()
  await expect(main.getByText('mati tidak bisa dihubungi')).toBeVisible()
})
