import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostInput } from '@shared/types'
import type { SecretStore } from '../security/secret-store'
import { JsonStore } from '../storage/json-store'
import { emptyInventory, InventoryService, type InventoryData } from './inventory.service'

vi.mock('../ssh/connect', () => ({ usableAgent: async () => undefined }))

class MemorySecrets implements SecretStore {
  values = new Map<string, string>()
  async get(key: string): Promise<string | null> {
    return this.values.get(key) ?? null
  }
  async set(key: string, value: string): Promise<void> {
    this.values.set(key, value)
  }
  async delete(key: string): Promise<void> {
    this.values.delete(key)
  }
  async has(key: string): Promise<boolean> {
    return this.values.has(key)
  }
}

let home: string
let saved: { HOME?: string; USERPROFILE?: string }
let secrets: MemorySecrets
let inventory: InventoryService

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'seasible-inv-pw-'))
  mkdirSync(join(home, '.ssh'))
  saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
  process.env.HOME = home
  process.env.USERPROFILE = home
  secrets = new MemorySecrets()
  inventory = new InventoryService(
    new JsonStore<InventoryData>(join(home, 'inventory.json'), emptyInventory),
    secrets
  )
})

afterEach(() => {
  process.env.HOME = saved.HOME
  process.env.USERPROFILE = saved.USERPROFILE
  rmSync(home, { recursive: true, force: true })
})

const base: HostInput = {
  name: 'web',
  address: '10.0.0.5',
  port: 22,
  user: 'deploy',
  groupIds: [],
  vars: {},
  notes: '',
  privateKeyPath: ''
}

describe('password login host', () => {
  it('menyimpan password terenkripsi dan tidak pernah mengembalikan nilainya', async () => {
    const host = await inventory.saveHost({ ...base, authMethod: 'password', password: 'pw1' })
    expect(host.hasPassword).toBe(true)
    expect(JSON.stringify(await inventory.listHosts())).not.toContain('pw1')
    expect(await inventory.passwordFor(host.id)).toBe('pw1')
  })

  it('menolak login password tanpa password', async () => {
    await expect(inventory.saveHost({ ...base, authMethod: 'password' })).rejects.toThrow(
      /password login SSH/
    )
  })

  it('mempertahankan password tersimpan saat edit tanpa mengetik ulang', async () => {
    const host = await inventory.saveHost({ ...base, authMethod: 'password', password: 'pw1' })
    const edited = await inventory.saveHost({ ...host, notes: 'baru', password: undefined })
    expect(edited.hasPassword).toBe(true)
    expect(await inventory.passwordFor(host.id)).toBe('pw1')
  })

  it('memakai password login sebagai password sudo bila diminta', async () => {
    const host = await inventory.saveHost({
      ...base,
      authMethod: 'password',
      password: 'pw1',
      sudoFromLogin: true
    })
    expect(host.hasSudoPassword).toBe(true)
    expect(await inventory.sudoPasswordFor(host.id)).toBe('pw1')

    // Edit berikutnya tanpa mengetik password: sudo tetap memakai password login tersimpan.
    await inventory.saveHost({ ...host, sudoPassword: null, sudoFromLogin: true })
    expect(await inventory.sudoPasswordFor(host.id)).toBe('pw1')
  })

  it('menghapus password saat kembali ke login key', async () => {
    const host = await inventory.saveHost({ ...base, authMethod: 'both', password: 'pw1' })
    const edited = await inventory.saveHost({ ...host, authMethod: 'key' })
    expect(edited.hasPassword).toBe(false)
    expect(await inventory.passwordFor(host.id)).toBeNull()
  })

  it('login password tidak menyimpan path key', async () => {
    const host = await inventory.saveHost({
      ...base,
      authMethod: 'password',
      password: 'pw1',
      privateKeyPath: 'C:/keys/id_ed25519'
    })
    expect(host.privateKeyPath).toBe('')
  })

  it('key terkunci tidak menghalangi host yang punya password cadangan', async () => {
    const keyPath = join(home, '.ssh', 'locked')
    // Header OpenSSH terenkripsi cukup untuk dikenali sebagai key berpassphrase.
    writeFileSync(
      keyPath,
      '-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00\n\nAAAA\n-----END RSA PRIVATE KEY-----\n'
    )
    await inventory.saveHost({ ...base, name: 'k', privateKeyPath: keyPath })
    await inventory.saveHost({
      ...base,
      name: 'b',
      authMethod: 'both',
      password: 'pw1',
      privateKeyPath: keyPath
    })
    const hosts = await inventory.listHosts()
    expect(hosts.find((h) => h.name === 'k')?.keyLocked).toBe(true)
    expect(hosts.find((h) => h.name === 'b')?.keyLocked).toBe(false)
  })

  it('menghapus password saat host dihapus', async () => {
    const host = await inventory.saveHost({ ...base, authMethod: 'password', password: 'pw1' })
    await inventory.deleteHost(host.id)
    expect([...secrets.values.keys()]).toEqual([])
  })
})
