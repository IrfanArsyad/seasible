import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pickDefaultKeys } from '@shared/ssh-keys'
import type { SecretStore } from '../security/secret-store'
import { listPrivateKeys, readPrivateKey } from '../ssh/key-files'
import { JsonStore } from '../storage/json-store'
import { SshService } from './ssh.service'
import { emptyInventory, InventoryService, type InventoryData } from './inventory.service'

// Tidak ada ssh-agent: host tanpa key hanya bisa memakai key default di .ssh.
vi.mock('../ssh/connect', () => ({ defaultAgent: () => undefined }))

const hasKeygen = (() => {
  try {
    execFileSync('ssh-keygen', ['-?'], { stdio: 'ignore' })
    return true
  } catch (error) {
    // ssh-keygen keluar dengan kode bukan nol untuk -?, tetapi tetap ada.
    return (error as NodeJS.ErrnoException).code !== 'ENOENT'
  }
})()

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

const BOM = String.fromCharCode(0xfeff)

let home: string
let sshDir: string
let saved: { HOME?: string; USERPROFILE?: string }
let inventory: InventoryService

function keygen(name: string, passphrase: string): string {
  const path = join(sshDir, name)
  execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', passphrase, '-f', path, '-C', ''])
  return path
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'seasible-home-'))
  sshDir = join(home, '.ssh')
  mkdirSync(sshDir)
  saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
  process.env.HOME = home
  process.env.USERPROFILE = home
  inventory = new InventoryService(
    new JsonStore<InventoryData>(join(home, 'inventory.json'), emptyInventory),
    new MemorySecrets()
  )
})

afterEach(() => {
  process.env.HOME = saved.HOME
  process.env.USERPROFILE = saved.USERPROFILE
  rmSync(home, { recursive: true, force: true })
})

const hostInput = {
  address: '10.0.0.5',
  port: 22,
  user: 'deploy',
  groupIds: [],
  vars: {},
  notes: ''
}

describe.skipIf(!hasKeygen)('passphrase key default', () => {
  it('host tanpa private key ditandai menunggu passphrase bila key default terkunci', async () => {
    const key = keygen('id_ed25519', 'rahasia-123')
    await inventory.saveHost({ ...hostInput, name: 'web', privateKeyPath: '' })

    const [web] = await inventory.listHosts()
    expect(web.keyLocked).toBe(true)
    expect(web.defaultKeyPath?.toLowerCase()).toBe(key.toLowerCase())
  })

  it('tidak menandai apa pun bila ada key default tanpa passphrase', async () => {
    keygen('id_ed25519', 'rahasia-123')
    keygen('id_rsa', '')
    await inventory.saveHost({ ...hostInput, name: 'web', privateKeyPath: '' })

    const [web] = await inventory.listHosts()
    expect(web.keyLocked).toBe(false)
    expect(web.defaultKeyPath).toBeUndefined()
  })

  it('passphrase untuk key default ikut membuka host lain tanpa private key', async () => {
    const key = keygen('id_ed25519', 'rahasia-123')
    await inventory.saveHost({ ...hostInput, name: 'web', privateKeyPath: '' })
    await inventory.saveHost({ ...hostInput, name: 'db', privateKeyPath: '' })

    const web = (await inventory.listHosts()).find((h) => h.name === 'web')!
    await inventory.saveHost({
      ...hostInput,
      id: web.id,
      name: 'web',
      privateKeyPath: key,
      passphrase: 'rahasia-123'
    })

    const hosts = await inventory.listHosts()
    expect(hosts.every((h) => !h.keyLocked && h.hasPassphrase)).toBe(true)
    expect(hosts.every((h) => h.privateKeyPath === key)).toBe(true)
  })

  it('import ssh config: host tanpa IdentityFile memakai key default', async () => {
    const key = keygen('id_ed25519', 'rahasia-123')
    const other = join(sshDir, 'deploy_key')
    writeFileSync(
      join(sshDir, 'config'),
      `Host web\n  HostName 192.0.2.10\n\nHost db\n  HostName 192.0.2.11\n  IdentityFile ${other}\n`
    )
    const entries = await new SshService().readConfig()
    expect(entries.find((e) => e.alias === 'web')?.identityFile).toBe(key)
    expect(entries.find((e) => e.alias === 'db')?.identityFile).toBe(other)
  })

  it('key dengan BOM atau baris kosong di awal tetap dikenali', async () => {
    const key = keygen('id_ed25519', '')
    writeFileSync(key, `${BOM}\r\n${readFileSync(key, 'utf8')}`)

    const keys = await listPrivateKeys()
    expect(keys.map((k) => k.name)).toEqual(['id_ed25519'])
    expect(pickDefaultKeys(keys).plain?.name).toBe('id_ed25519')
    expect(await readPrivateKey(key)).toMatch(/^-----BEGIN OPENSSH PRIVATE KEY-----\n/)
  })
})

describe('format key', () => {
  it('key PuTTY diberi petunjuk konversi', async () => {
    const path = join(sshDir, 'server.ppk')
    writeFileSync(path, 'PuTTY-User-Key-File-3: ssh-ed25519\nEncryption: none\n')
    await expect(readPrivateKey(path)).rejects.toThrow(/PuTTYgen/)
  })

  it('urutan key default: tanpa passphrase didahulukan', () => {
    const keys = [
      { path: 'a', name: 'id_rsa', encrypted: false },
      { path: 'b', name: 'id_ed25519', encrypted: true },
      { path: 'c', name: 'deploy', encrypted: false }
    ]
    expect(pickDefaultKeys(keys)).toEqual({ plain: keys[0], locked: keys[1] })
    expect(pickDefaultKeys([keys[2]])).toEqual({ plain: undefined, locked: undefined })
  })
})
