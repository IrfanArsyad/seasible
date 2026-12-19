import { expect, test } from './fixtures'

test('menutup jendela menyembunyikan aplikasi ke tray, membuka lagi memunculkannya', async ({
  app,
  page
}) => {
  await expect(page.locator('nav')).toBeVisible()
  const state = await app.evaluate(async ({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.close()
    await new Promise((r) => setTimeout(r, 500))
    return { count: BrowserWindow.getAllWindows().length, visible: window.isVisible() }
  })
  expect(state).toEqual({ count: 1, visible: false })

  const shown = await app.evaluate(async ({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.show()
    return window.isVisible()
  })
  expect(shown).toBe(true)
})
