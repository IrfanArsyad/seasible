import { expect, openPage, test } from './fixtures'

test('memori menandai catatan bermasalah dan menghapus catatan server hilang', async ({ page }) => {
  await page.evaluate(async () => {
    await window.api.inventory.saveHost({
      name: 'web',
      address: '192.0.2.10',
      port: 22,
      user: 'root',
      groupIds: [],
      vars: {},
      notes: ''
    } as never)
    await window.api.ai.memorySave({
      host: 'web',
      text: 'Aplikasi toko di /var/www/toko port 3001 lewat PM2.'
    })
    await window.api.ai.memorySave({
      host: 'web',
      text: 'Aplikasi toko di /var/www/toko, port 3001, lewat PM2'
    })
    await window.api.ai.memorySave({ host: 'lama', text: 'Server lama memakai port 2222.' })
  })

  await openPage(page, 'Asisten AI')
  await page.getByRole('button', { name: /^Memori/ }).click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByText('Server sudah tidak ada', { exact: true })).toBeVisible()
  await expect(modal.getByText('Mirip catatan lain', { exact: true })).toBeVisible()

  await modal.getByRole('button', { name: /catatan server hilang/ }).click()
  await page.getByRole('button', { name: 'Hapus', exact: true }).last().click()
  await expect(modal.getByText('Server lama memakai port 2222.')).toBeHidden()
  const hosts = await page.evaluate(async () =>
    (await window.api.ai.memoryList()).notes.map((n) => n.host)
  )
  expect(hosts).toEqual(['web', 'web'])
})
