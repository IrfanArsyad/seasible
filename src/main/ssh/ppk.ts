import { createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { argon2dAsync, argon2iAsync, argon2idAsync } from '@noble/hashes/argon2'
import { t } from '../app/locale'
import { WrongPassphraseError } from './key-decrypt'

/**
 * Key PuTTY (.ppk) versi 2 dan 3 diubah menjadi format OpenSSH di memori, supaya bisa dipakai
 * ssh2 maupun Ansible (OpenSSH tidak mengenal .ppk). File aslinya tidak pernah diubah dan hasil
 * konversi tidak ditulis ke disk komputer ini.
 */

const HEADER = /^PuTTY-User-Key-File-(\d+):\s*(\S+)/

export const isPuttyKey = (content: string): boolean =>
  HEADER.test(content.replace(/^\uFEFF/, '').trimStart())

interface PpkFile {
  version: number
  algorithm: string
  encryption: string
  comment: string
  publicBlob: Buffer
  privateBlob: Buffer
  mac: Buffer
  kdf?: { type: string; memory: number; passes: number; parallelism: number; salt: Buffer }
}

class PpkFormatError extends Error {
  constructor(detail: string) {
    super(t('File .ppk tidak valid: {detail}.', { detail }))
    this.name = 'PpkFormatError'
  }
}

/** Baca struktur teks .ppk: pasangan "Nama: nilai" dan blok base64 Public/Private-Lines. */
function parsePpk(content: string): PpkFile {
  const lines = content
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .trim()
    .split('\n')
  const fields = new Map<string, string>()
  const blocks = new Map<string, Buffer>()
  let version = 0
  let algorithm = ''

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const header = HEADER.exec(line)
    if (header) {
      version = Number(header[1])
      algorithm = header[2]
      continue
    }
    const sep = line.indexOf(':')
    if (sep < 0) continue
    const name = line.slice(0, sep).trim()
    const value = line.slice(sep + 1).trim()
    const block = /^(Public|Private)-Lines$/.exec(name)
    if (block) {
      const count = Number(value)
      if (!Number.isInteger(count) || count < 0 || i + 1 + count > lines.length)
        throw new PpkFormatError(t('jumlah baris {name} salah', { name }))
      blocks.set(block[1], Buffer.from(lines.slice(i + 1, i + 1 + count).join(''), 'base64'))
      i += count
      continue
    }
    fields.set(name, value)
  }

  if (version === 1) {
    throw new PpkFormatError(
      t(
        'ini format PuTTY lama (versi 1). Buka di PuTTYgen lalu simpan ulang dengan Save private key'
      )
    )
  }
  if (version !== 2 && version !== 3) throw new PpkFormatError(t('versi tidak dikenal'))

  const publicBlob = blocks.get('Public')
  const privateBlob = blocks.get('Private')
  const mac = fields.get('Private-MAC')
  if (!publicBlob?.length || !privateBlob || !mac)
    throw new PpkFormatError(t('bagian key tidak lengkap'))

  const encryption = fields.get('Encryption') ?? 'none'
  if (encryption !== 'none' && encryption !== 'aes256-cbc')
    throw new PpkFormatError(t('enkripsi "{encryption}" tidak didukung', { encryption }))

  let kdf: PpkFile['kdf']
  if (version === 3 && encryption !== 'none') {
    const type = fields.get('Key-Derivation') ?? ''
    if (!['Argon2id', 'Argon2i', 'Argon2d'].includes(type))
      throw new PpkFormatError(t('derivasi kunci "{type}" tidak didukung', { type }))
    kdf = {
      type,
      memory: Number(fields.get('Argon2-Memory')),
      passes: Number(fields.get('Argon2-Passes')),
      parallelism: Number(fields.get('Argon2-Parallelism')),
      salt: Buffer.from(fields.get('Argon2-Salt') ?? '', 'hex')
    }
    if (![kdf.memory, kdf.passes, kdf.parallelism].every((n) => Number.isInteger(n) && n > 0))
      throw new PpkFormatError(t('parameter Argon2 rusak'))
    // Batas wajar supaya file aneh tidak menghabiskan memori aplikasi (bawaan PuTTY 8 MiB).
    if (kdf.memory > 1024 * 1024) throw new PpkFormatError(t('parameter Argon2 terlalu besar'))
  }

  return {
    version,
    algorithm,
    encryption,
    comment: fields.get('Comment') ?? '',
    publicBlob,
    privateBlob,
    mac: Buffer.from(mac, 'hex'),
    kdf
  }
}

/** Apakah .ppk ini dikunci passphrase. */
export function ppkIsEncrypted(content: string): boolean {
  const match = /^Encryption:\s*(\S+)/m.exec(content)
  return Boolean(match && match[1] !== 'none')
}

function sshString(value: Buffer | string): Buffer {
  const data = typeof value === 'string' ? Buffer.from(value, 'utf8') : value
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  return Buffer.concat([length, data])
}

class Reader {
  private offset = 0
  constructor(private readonly data: Buffer) {}

  string(): Buffer {
    if (this.offset + 4 > this.data.length) throw new PpkFormatError(t('isi key terpotong'))
    const length = this.data.readUInt32BE(this.offset)
    const start = this.offset + 4
    if (start + length > this.data.length) throw new PpkFormatError(t('isi key terpotong'))
    this.offset = start + length
    return this.data.subarray(start, start + length)
  }
}

interface Secrets {
  cipherKey?: Buffer
  iv?: Buffer
  macKey: Buffer
  mac: 'sha1' | 'sha256'
}

async function deriveSecrets(ppk: PpkFile, passphrase: string): Promise<Secrets> {
  const pass = Buffer.from(passphrase, 'utf8')
  const encrypted = ppk.encryption !== 'none'

  if (ppk.version === 2) {
    const macKey = createHash('sha1')
      .update('putty-private-key-file-mac-key')
      .update(encrypted ? pass : Buffer.alloc(0))
      .digest()
    if (!encrypted) return { macKey, mac: 'sha1' }
    const block = (n: number): Buffer =>
      createHash('sha1')
        .update(Buffer.from([0, 0, 0, n]))
        .update(pass)
        .digest()
    return {
      cipherKey: Buffer.concat([block(0), block(1)]).subarray(0, 32),
      iv: Buffer.alloc(16),
      macKey,
      mac: 'sha1'
    }
  }

  // Versi 3: tanpa passphrase, kunci MAC kosong. Dengan passphrase, Argon2 menghasilkan
  // 80 byte: kunci AES (32), IV (16), dan kunci MAC (32).
  if (!encrypted || !ppk.kdf) return { macKey: Buffer.alloc(0), mac: 'sha256' }
  const { type, memory, passes, parallelism, salt } = ppk.kdf
  const argon =
    type === 'Argon2id' ? argon2idAsync : type === 'Argon2i' ? argon2iAsync : argon2dAsync
  const derived = Buffer.from(
    await argon(pass, salt, { t: passes, m: memory, p: parallelism, dkLen: 80, asyncTick: 20 })
  )
  return {
    cipherKey: derived.subarray(0, 32),
    iv: derived.subarray(32, 48),
    macKey: derived.subarray(48, 80),
    mac: 'sha256'
  }
}

/** Isi bagian privat format OpenSSH untuk tiap jenis key, dari blob publik dan privat PuTTY. */
function opensshFields(algorithm: string, publicBlob: Buffer, privateBlob: Buffer): Buffer[] {
  const pub = new Reader(publicBlob)
  const priv = new Reader(privateBlob)
  const type = pub.string().toString('latin1')
  if (type !== algorithm) throw new PpkFormatError(t('jenis key tidak cocok'))

  if (type === 'ssh-rsa') {
    const e = pub.string()
    const n = pub.string()
    const [d, p, q, iqmp] = [priv.string(), priv.string(), priv.string(), priv.string()]
    return [n, e, d, iqmp, p, q]
  }
  if (type === 'ssh-dss') {
    const [p, q, g, y] = [pub.string(), pub.string(), pub.string(), pub.string()]
    return [p, q, g, y, priv.string()]
  }
  if (type.startsWith('ecdsa-sha2-')) {
    const curve = pub.string()
    const point = pub.string()
    return [curve, point, priv.string()]
  }
  if (type === 'ssh-ed25519') {
    const publicKey = pub.string()
    const seed = priv.string()
    if (publicKey.length !== 32 || seed.length !== 32)
      throw new PpkFormatError(t('key ed25519 rusak'))
    return [publicKey, Buffer.concat([seed, publicKey])]
  }
  throw new Error(
    t(
      'Jenis key {type} tidak didukung OpenSSH maupun Ansible. Buat key baru jenis ed25519 atau RSA.',
      { type }
    )
  )
}

/**
 * Ubah isi file .ppk menjadi private key OpenSSH tanpa passphrase. Passphrase salah memicu
 * `WrongPassphraseError`; MAC yang tidak cocok pada key tanpa passphrase berarti file rusak.
 */
export async function convertPpk(content: string, passphrase?: string | null): Promise<string> {
  const ppk = parsePpk(content)
  const encrypted = ppk.encryption !== 'none'
  if (encrypted && !passphrase) throw new WrongPassphraseError()

  const secrets = await deriveSecrets(ppk, encrypted ? (passphrase ?? '') : '')
  let privateBlob = ppk.privateBlob
  if (encrypted) {
    if (privateBlob.length % 16 !== 0) throw new PpkFormatError(t('panjang data terenkripsi salah'))
    const decipher = createDecipheriv('aes-256-cbc', secrets.cipherKey!, secrets.iv!)
    decipher.setAutoPadding(false)
    privateBlob = Buffer.concat([decipher.update(privateBlob), decipher.final()])
  }

  const macData = Buffer.concat([
    sshString(ppk.algorithm),
    sshString(ppk.encryption),
    sshString(ppk.comment),
    sshString(ppk.publicBlob),
    sshString(privateBlob)
  ])
  const expected = createHmac(secrets.mac, secrets.macKey).update(macData).digest()
  if (expected.length !== ppk.mac.length || !timingSafeEqual(expected, ppk.mac)) {
    if (encrypted) throw new WrongPassphraseError()
    throw new PpkFormatError(t('isi key rusak atau sudah diubah (MAC tidak cocok)'))
  }

  const check = randomBytes(4)
  const body = Buffer.concat([
    check,
    check,
    sshString(ppk.algorithm),
    ...opensshFields(ppk.algorithm, ppk.publicBlob, privateBlob).map(sshString),
    sshString(ppk.comment)
  ])
  const pad = (8 - (body.length % 8)) % 8
  const padding = Buffer.from(Array.from({ length: pad }, (_, i) => i + 1))

  const output = Buffer.concat([
    Buffer.from('openssh-key-v1\0', 'latin1'),
    sshString('none'),
    sshString('none'),
    sshString(''),
    Buffer.from([0, 0, 0, 1]),
    sshString(ppk.publicBlob),
    sshString(Buffer.concat([body, padding]))
  ])
  const lines = output.toString('base64').match(/.{1,70}/g) ?? []
  return [
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    ...lines,
    '-----END OPENSSH PRIVATE KEY-----',
    ''
  ].join('\n')
}
