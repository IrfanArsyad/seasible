import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { t } from '../app/locale'
import type { JsonStore } from '../storage/json-store'
import { SshIssueError } from './issue'
import { localSshDir } from './local-paths'

/** Fingerprint host yang diingat Seasible, per nama host gaya known_hosts. */
export type KnownHostsData = Record<string, { key: string; fingerprint: string; addedAt: string }>

export const emptyKnownHosts = (): KnownHostsData => ({})

/** Format fingerprint yang sama dengan OpenSSH, misalnya `SHA256:abc...`. */
export function fingerprintOf(key: Buffer): string {
  return `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`
}

/** Nama host seperti di known_hosts: `host` untuk port 22, `[host]:port` untuk port lain. */
export function knownHostName(host: string, port: number): string {
  return port === 22 ? host : `[${host}]:${port}`
}

/** Jenis key dari blob public key SSH, misalnya `ssh-ed25519`. */
export function keyType(key: Buffer): string {
  if (key.length < 4) return ''
  const length = key.readUInt32BE(0)
  return key.toString('latin1', 4, 4 + length)
}

function matchesHost(field: string, name: string): boolean {
  if (field.startsWith('|1|')) {
    const [, , salt, hash] = field.split('|')
    if (!salt || !hash) return false
    const digest = createHmac('sha1', Buffer.from(salt, 'base64')).update(name).digest()
    const expected = Buffer.from(hash, 'base64')
    return expected.length === digest.length && timingSafeEqual(expected, digest)
  }
  // Pola wildcard dan negasi jarang dipakai untuk host key, jadi hanya nama persis yang dicocokkan.
  return field.split(',').some((pattern) => pattern.toLowerCase() === name.toLowerCase())
}

export interface KnownHostsMatch {
  keys: Buffer[]
  revoked: Buffer[]
}

/** Cari key untuk satu host di isi file known_hosts. Mendukung nama yang di-hash. */
export function findKnownHost(text: string, name: string): KnownHostsMatch {
  const match: KnownHostsMatch = { keys: [], revoked: [] }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue

    const tokens = line.split(/\s+/)
    const marker = tokens[0].startsWith('@') ? tokens.shift() : undefined
    const [hosts, , key] = tokens
    if (!hosts || !key || marker === '@cert-authority') continue
    if (!matchesHost(hosts, name)) continue

    const blob = Buffer.from(key, 'base64')
    if (marker === '@revoked') match.revoked.push(blob)
    else match.keys.push(blob)
  }
  return match
}

/**
 * Memeriksa host key server SSH.
 *
 * 1. Bila host ada di `~/.ssh/known_hosts` Windows dengan jenis key yang sama, key harus cocok.
 * 2. Bila tidak, dipakai fingerprint yang diingat Seasible.
 * 3. Host yang belum pernah dikenal diingat pada koneksi pertama (trust on first use).
 */
export class HostKeyVerifier {
  constructor(
    private readonly store: JsonStore<KnownHostsData>,
    private readonly knownHostsFile = join(localSshDir(), 'known_hosts')
  ) {}

  async verify(host: string, port: number, key: Buffer): Promise<void> {
    const name = knownHostName(host, port)
    const fingerprint = fingerprintOf(key)
    const type = keyType(key)

    const text = await readFile(this.knownHostsFile, 'utf8').catch(() => '')
    const known = findKnownHost(text, name)

    if (known.revoked.some((k) => k.equals(key))) {
      throw new SshIssueError(
        'hostKey',
        t('Host key {name} ditandai @revoked di known_hosts. Koneksi ditolak.', { name })
      )
    }
    const sameType = known.keys.filter((k) => keyType(k) === type)
    if (sameType.some((k) => k.equals(key))) return
    if (sameType.length) {
      throw new SshIssueError(
        'hostKey',
        t(
          'Host key {name} tidak cocok dengan ~/.ssh/known_hosts (sekarang {fingerprint}). Bisa jadi server diinstal ulang, atau koneksi disadap. Bila yakin aman, jalankan: ssh-keygen -R "{name}"',
          { name, fingerprint }
        )
      )
    }

    const stored = (await this.store.read())[name]
    if (stored) {
      if (stored.key === key.toString('base64')) return
      throw new SshIssueError(
        'hostKey',
        t(
          'Host key {name} berubah (dulu {old}, sekarang {fingerprint}). Bisa jadi server diinstal ulang, atau koneksi disadap. Bila yakin aman, lupakan fingerprint lama di halaman Monitoring.',
          { name, old: stored.fingerprint, fingerprint }
        )
      )
    }

    await this.store.update((data) => {
      data[name] = { key: key.toString('base64'), fingerprint, addedAt: new Date().toISOString() }
    })
  }

  /**
   * Isi file known_hosts untuk host-host ini saja, dari key yang sudah dipercaya Seasible
   * (`~/.ssh/known_hosts` Windows dan fingerprint yang diingat saat monitoring).
   * Dibawa ke control node saat run, supaya Ansible tidak menolak host yang sudah dikenal.
   */
  async knownHostsFor(targets: { address: string; port: number }[]): Promise<string> {
    const text = await readFile(this.knownHostsFile, 'utf8').catch(() => '')
    const stored = await this.store.read()
    const lines = new Set<string>()

    for (const { address, port } of targets) {
      const name = knownHostName(address, port || 22)
      const keys = findKnownHost(text, name).keys
      const remembered = stored[name]
      if (remembered) keys.push(Buffer.from(remembered.key, 'base64'))
      for (const key of keys) {
        const type = keyType(key)
        if (type) lines.add(`${name} ${type} ${key.toString('base64')}`)
      }
    }
    return lines.size ? `${[...lines].join('\n')}\n` : ''
  }

  async forget(host: string, port: number): Promise<void> {
    const name = knownHostName(host, port)
    await this.store.update((data) => {
      delete data[name]
    })
  }
}
