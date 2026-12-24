import { expect, openPage, test } from './fixtures'

const PAGES = [
  'Dashboard',
  'Asisten AI',
  'Inventory',
  'Monitoring',
  'File',
  'Database',
  'Clone server',
  'Workflow',
  'Paket & Firewall',
  'Playbooks',
  'Perintah',
  'Cloudflare',
  'Terminal',
  'Runs',
  'Settings'
]

test('semua halaman terbuka tanpa error', async ({ page, errors }) => {
  for (const label of PAGES) {
    await openPage(page, label)
    await expect(
      page.locator('nav').getByRole('button', { name: label, exact: true })
    ).toHaveAttribute('aria-current', 'page')
    // Halaman dimuat terpisah (lazy), jadi tunggu sampai judulnya tampil.
    await expect(page.locator('main h1').first(), `halaman ${label} tampil`).toBeVisible()
  }
  expect(errors).toEqual([])
})
