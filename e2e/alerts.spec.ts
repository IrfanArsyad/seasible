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

  await openPage(page, 'Monitoring')
  await expect(page.locator('main').getByText('mati tidak bisa dihubungi')).toBeVisible()
})
