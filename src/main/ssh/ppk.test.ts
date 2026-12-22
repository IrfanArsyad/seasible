import {
  createCipheriv,
  createHash,
  createHmac,
  generateKeyPairSync,
  randomBytes,
  verify,
  type KeyObject
} from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { argon2id } from '@noble/hashes/argon2'
import { utils } from 'ssh2'
import { WrongPassphraseError } from './key-decrypt'
import { convertPpk, isPuttyKey, ppkIsEncrypted } from './ppk'

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, '__fixtures__', name), 'utf8')

type ParsedKey = Exclude<ReturnType<typeof utils.parseKey>, Error | unknown[]>

function parse(text: string, passphrase?: string): ParsedKey {
  const key = utils.parseKey(text, passphrase)
  if (key instanceof Error) throw key
  return (Array.isArray(key) ? key[0] : key) as ParsedKey
}

/* ---------- Penulis .ppk sesuai spesifikasi PuTTY, khusus untuk test ---------- */

const str = (value: Buffer | string): Buffer => {
  const data = typeof value === 'string' ? Buffer.from(value) : value
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  return Buffer.concat([length, data])
}

/** mpint SSH dari bilangan big-endian tak bertanda. */
const mpint = (raw: Buffer): Buffer => {
  let start = 0
  while (start < raw.length - 1 && raw[start] === 0) start++
  const trimmed = raw.subarray(start)
  return str(trimmed[0] & 0x80 ? Buffer.concat([Buffer.from([0]), trimmed]) : trimmed)
}

const b64url = (value: string | undefined): Buffer => Buffer.from(value ?? '', 'base64url')

interface KeyParts {
  algorithm: string
  publicBlob: Buffer
  privateBlob: Buffer
  publicKey: KeyObject
  privateKey: KeyObject
}

function keyParts(kind: 'ed25519' | 'ecdsa' | 'rsa'): KeyParts {
  if (kind === 'ed25519') {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519')
    const jwk = privateKey.export({ format: 'jwk' })
    return {
      algorithm: 'ssh-ed25519',
      publicBlob: Buffer.concat([str('ssh-ed25519'), str(b64url(jwk.x))]),
      privateBlob: str(b64url(jwk.d)),
      publicKey,
      privateKey
    }
  }
  if (kind === 'ecdsa') {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const jwk = privateKey.export({ format: 'jwk' })
    const point = Buffer.concat([Buffer.from([4]), b64url(jwk.x), b64url(jwk.y)])
    return {
      algorithm: 'ecdsa-sha2-nistp256',
      publicBlob: Buffer.concat([str('ecdsa-sha2-nistp256'), str('nistp256'), str(point)]),
      privateBlob: mpint(b64url(jwk.d)),
      publicKey,
      privateKey
    }
  }
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = privateKey.export({ format: 'jwk' })
  return {
    algorithm: 'ssh-rsa',
    publicBlob: Buffer.concat([str('ssh-rsa'), mpint(b64url(jwk.e)), mpint(b64url(jwk.n))]),
    privateBlob: Buffer.concat([jwk.d, jwk.p, jwk.q, jwk.qi].map((v) => mpint(b64url(v)))),
    publicKey,
    privateKey
  }
}

const lines = (data: Buffer): string[] => data.toString('base64').match(/.{1,64}/g) ?? []

function writePpk(
  parts: KeyParts,
  options: { version: 2 | 3; passphrase?: string; comment?: string }
): string {
  const { version, passphrase } = options
  const comment = options.comment ?? 'test-key'
  const encryption = passphrase ? 'aes256-cbc' : 'none'
  let priv = parts.privateBlob
  if (passphrase) {
    const pad = 16 - (priv.length % 16 || 16)
    priv = Buffer.concat([priv, randomBytes(pad)])
  }

  const header: string[] = []
  let cipherKey = Buffer.alloc(0)
  let iv = Buffer.alloc(16)
  let macKey: Buffer
  if (version === 2) {
    const pass = Buffer.from(passphrase ?? '')
    macKey = createHash('sha1').update('putty-private-key-file-mac-key').update(pass).digest()
    if (passphrase) {
      const block = (n: number): Buffer =>
        createHash('sha1')
          .update(Buffer.from([0, 0, 0, n]))
          .update(pass)
          .digest()
      cipherKey = Buffer.concat([block(0), block(1)]).subarray(0, 32)
    }
  } else if (passphrase) {
    const salt = randomBytes(16)
    const derived = Buffer.from(argon2id(passphrase, salt, { t: 2, m: 64, p: 1, dkLen: 80 }))
    cipherKey = derived.subarray(0, 32)
    iv = derived.subarray(32, 48)
    macKey = derived.subarray(48, 80)
    header.push(
      'Key-Derivation: Argon2id',
      'Argon2-Memory: 64',
      'Argon2-Passes: 2',
      'Argon2-Parallelism: 1',
      `Argon2-Salt: ${salt.toString('hex')}`
    )
  } else {
    macKey = Buffer.alloc(0)
  }

  const mac = createHmac(version === 2 ? 'sha1' : 'sha256', macKey)
    .update(
      Buffer.concat([
        str(parts.algorithm),
        str(encryption),
        str(comment),
        str(parts.publicBlob),
        str(priv)
      ])
    )
    .digest('hex')

  let stored = priv
  if (passphrase) {
    const cipher = createCipheriv('aes-256-cbc', cipherKey, iv)
    cipher.setAutoPadding(false)
    stored = Buffer.concat([cipher.update(priv), cipher.final()])
  }

  const pub = lines(parts.publicBlob)
  const sec = lines(stored)
  return [
    `PuTTY-User-Key-File-${version}: ${parts.algorithm}`,
    `Encryption: ${encryption}`,
    `Comment: ${comment}`,
    `Public-Lines: ${pub.length}`,
    ...pub,
    ...header,
    `Private-Lines: ${sec.length}`,
    ...sec,
    `Private-MAC: ${mac}`,
    ''
  ].join('\r\n')
}

/** Key hasil konversi harus bisa menandatangani data yang lolos verifikasi key publik asli. */
function expectSameKey(converted: string, parts: KeyParts): void {
  const key = parse(converted)
  expect(key.type).toBe(parts.algorithm)
  expect(Buffer.from(key.getPublicSSH()).equals(parts.publicBlob)).toBe(true)
  const data = randomBytes(64)
  const signature = key.sign(data)
  expect(signature).toBeInstanceOf(Buffer)
  expect(key.verify(data, signature as Buffer)).toBe(true)
  if (parts.algorithm === 'ssh-ed25519') {
    expect(verify(null, data, parts.publicKey, signature as Buffer)).toBe(true)
  }
}

describe('PuTTY .ppk', () => {
  it('mengenali file .ppk dan status passphrase-nya', () => {
    expect(isPuttyKey(fixture('ppk_rsa.ppk'))).toBe(true)
    expect(isPuttyKey('﻿' + fixture('ppk_rsa.ppk'))).toBe(true)
    expect(isPuttyKey('-----BEGIN OPENSSH PRIVATE KEY-----')).toBe(false)
    expect(ppkIsEncrypted(fixture('ppk_rsa.ppk'))).toBe(false)
    expect(ppkIsEncrypted(fixture('ppk_rsa_enc.ppk'))).toBe(true)
  })

  // File asli buatan PuTTYgen (fixture ssh2). Parser .ppk milik ssh2 jadi pembanding.
  it.each([
    ['ppk_rsa.ppk', undefined],
    ['ppk_rsa_enc.ppk', 'node.js'],
    ['ppk_dsa_enc.ppk', 'node.js']
  ])('konversi %s buatan PuTTYgen identik dengan pembacaan ssh2', async (name, pass) => {
    const original = parse(fixture(name), pass)
    const converted = await convertPpk(fixture(name), pass)
    expect(converted).toMatch(/^-----BEGIN OPENSSH PRIVATE KEY-----\n/)
    const key = parse(converted)
    expect(key.type).toBe(original.type)
    expect(key.comment).toBe(original.comment)
    expect(key.getPrivatePEM()).toBe(original.getPrivatePEM())
    expect(Buffer.from(key.getPublicSSH()).equals(Buffer.from(original.getPublicSSH()))).toBe(true)
  })

  it('passphrase salah atau kosong ditolak', async () => {
    await expect(convertPpk(fixture('ppk_rsa_enc.ppk'), 'salah')).rejects.toBeInstanceOf(
      WrongPassphraseError
    )
    await expect(convertPpk(fixture('ppk_rsa_enc.ppk'))).rejects.toBeInstanceOf(
      WrongPassphraseError
    )
  })

  it('file yang diubah ketahuan lewat MAC', async () => {
    const tampered = fixture('ppk_rsa.ppk').replace(/Comment: .*/, 'Comment: diubah')
    await expect(convertPpk(tampered)).rejects.toThrow(/MAC tidak cocok/)
  })

  it.each([
    ['ed25519', 2, undefined],
    ['ed25519', 3, undefined],
    ['ed25519', 3, 'rahasia'],
    ['ecdsa', 3, 'rahasia'],
    ['rsa', 3, 'rahasia'],
    ['ecdsa', 2, 'rahasia'],
    ['rsa', 2, undefined]
  ] as const)('%s versi %i passphrase=%s', async (kind, version, pass) => {
    const parts = keyParts(kind)
    const ppk = writePpk(parts, { version, passphrase: pass })
    expectSameKey(await convertPpk(ppk, pass), parts)
    if (pass) {
      await expect(convertPpk(ppk, 'keliru')).rejects.toBeInstanceOf(WrongPassphraseError)
    }
  })

  it('format PuTTY versi 1 diberi petunjuk', async () => {
    await expect(convertPpk('PuTTY-User-Key-File-1: ssh-rsa\nEncryption: none\n')).rejects.toThrow(
      /versi 1/
    )
  })

  describe('dipakai ssh-keygen (OpenSSH asli)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ppk-'))
    afterAll(() => rmSync(dir, { recursive: true, force: true }))

    it('ssh-keygen -y membaca hasil konversi dan memberi public key yang sama', async () => {
      const { spawnSync } = await import('node:child_process')
      const probe = spawnSync('ssh-keygen', ['-?'], { encoding: 'utf8' })
      if (probe.error) return // ssh-keygen tidak tersedia di mesin ini.
      for (const kind of ['ed25519', 'ecdsa', 'rsa'] as const) {
        const parts = keyParts(kind)
        const path = join(dir, kind)
        writeFileSync(path, await convertPpk(writePpk(parts, { version: 3 })), { mode: 0o600 })
        const out = spawnSync('ssh-keygen', ['-y', '-f', path], { encoding: 'utf8' })
        expect(out.stderr).toBe('')
        const [type, blob] = out.stdout.trim().split(/\s+/)
        expect(type).toBe(parts.algorithm)
        expect(Buffer.from(blob, 'base64').equals(parts.publicBlob)).toBe(true)
      }
    })
  })
})
