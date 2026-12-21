import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  test as base,
  expect,
  type ElectronApplication,
  type Page
} from '@playwright/test'

const ROOT = resolve(__dirname, '..')

interface Fixtures {
  /** Folder data sementara, dihapus setelah tes. */
  userData: string
  /** Folder home sementara (berisi .ssh kosong), supaya ~/.ssh asli tidak ikut terbaca. */
  home: string
  app: ElectronApplication
  page: Page
  /** Error JavaScript dan console.error dari jendela selama tes. */
  errors: string[]
}

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern -- Playwright mewajibkan pola objek.
  userData: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'seasible-e2e-'))
    await use(dir)
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  },
  // eslint-disable-next-line no-empty-pattern -- Playwright mewajibkan pola objek.
  home: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'seasible-home-'))
    await mkdir(join(dir, '.ssh'))
    await use(dir)
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  },
  app: async ({ userData, home }, use) => {
    const app = await electron.launch({
      args: [ROOT, `--user-data-dir=${userData}`],
      env: {
        ...process.env,
        SEASIBLE_ALLOW_MULTI: '1',
        HOME: home,
        USERPROFILE: home
      } as Record<string, string>
    })
    await use(app)
    await app.close()
  },
  // eslint-disable-next-line no-empty-pattern -- Playwright mewajibkan pola objek.
  errors: async ({}, use) => {
    await use([])
  },
  page: async ({ app, errors }, use) => {
    const page = await app.firstWindow()
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await expect(page.locator('nav')).toBeVisible()
    await use(page)
  }
})

export { expect }

/** Buka halaman lewat sidebar. */
export async function openPage(page: Page, label: string): Promise<void> {
  await page.locator('nav').getByRole('button', { name: label, exact: true }).click()
}
