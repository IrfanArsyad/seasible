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
    // Halaman dimuat terpisah (lazy), jadi tunggu sampai isinya tampil.
    // Halaman Workflow berupa kanvas tanpa judul; halaman lain punya judul h1.
    const ready = label === 'Workflow' ? 'main .svelte-flow' : 'main h1'
    await expect(page.locator(ready).first(), `halaman ${label} tampil`).toBeVisible()
  }
  expect(errors).toEqual([])
})
