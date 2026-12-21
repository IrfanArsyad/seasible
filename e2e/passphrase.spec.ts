import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, openPage, test } from './fixtures'

/** Buat key ed25519 berpassphrase di ~/.ssh sementara milik tes. */
function lockedKey(home: string): string {
  const path = join(home, '.ssh', 'id_ed25519')
  execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', 'rahasia-123', '-f', path, '-C', ''])
  return path
}

test('host tanpa private key meminta passphrase key default', async ({ page, home, userData }) => {
  const key = lockedKey(home)
  // Host lama yang disimpan tanpa private key, seperti hasil versi sebelumnya.
  const now = new Date().toISOString()
  await mkdir(join(userData, 'data'), { recursive: true })
  await writeFile(
    join(userData, 'data', 'inventory.json'),
    JSON.stringify({
      groups: [],
      hosts: [
        {
          id: 'h1',
          name: 'uji-web',
          address: '192.0.2.10',
          port: 22,
          user: 'deploy',
          groupIds: [],
          vars: {},
          notes: '',
          privateKeyPath: '',
          hasPassphrase: false,
          hasSudoPassword: false,
          createdAt: now,
          updatedAt: now
        }
      ]
    })
  )
  await page.reload()
  await openPage(page, 'Inventory')

  const row = page.getByRole('row').filter({ hasText: 'uji-web' })
  await row.getByRole('button', { name: 'Isi passphrase' }).click()
  await expect(page.getByLabel('Private key (opsional)', { exact: true })).toHaveValue(key)
  await page.getByLabel('Passphrase key', { exact: true }).fill('rahasia-123')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()

  await expect(row).toBeVisible()
  await expect(row.getByRole('button', { name: 'Isi passphrase' })).toHaveCount(0)
})

test('host baru langsung memakai key default dan meminta passphrase-nya', async ({
  page,
  home
}) => {
  const key = lockedKey(home)
  await openPage(page, 'Inventory')
  await page.getByRole('button', { name: 'Tambah host' }).first().click()

  await expect(page.getByLabel('Private key (opsional)', { exact: true })).toHaveValue(key)
  await expect(page.getByLabel('Passphrase key', { exact: true })).toHaveAttribute(
    'placeholder',
    'Wajib untuk key ini'
  )
})
