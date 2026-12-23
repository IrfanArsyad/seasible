import { createDecipheriv, createPrivateKey } from 'node:crypto'
import { pbkdf as bcryptPbkdf } from 'bcrypt-pbkdf'
import { t } from '../app/locale'

/**
 * Buka private key yang dilindungi passphrase dan kembalikan versi tanpa passphrase.
 *
 * Dipakai saat run: key didekripsi di komputer ini, lalu salinan sementaranya diunggah ke
 * folder run di control node (izin 600, dihapus setelah run). Passphrase tidak pernah
 * meninggalkan komputer ini.
 */
export function decryptPrivateKey(content: string, passphrase: string): string {
  if (content.includes('-----BEGIN OPENSSH PRIVATE KEY-----')) {
    return decryptOpenSsh(content, passphrase)
  }
  return decryptPem(content, passphrase)
}

export class WrongPassphraseError extends Error {
  constructor() {
    super(t('Passphrase salah.'))
    this.name = 'WrongPassphraseError'
  }
}

/* ---------- Format PEM lama (PKCS#1, SEC1, PKCS#8) ---------- */

function decryptPem(content: string, passphrase: string): string {
  let key
  try {
    key = createPrivateKey({ key: content, format: 'pem', passphrase })
  } catch {
    throw new WrongPassphraseError()
  }

  // Pertahankan jenis PEM aslinya supaya OpenSSH versi lama tetap bisa membacanya.
  if (content.includes('BEGIN RSA PRIVATE KEY')) {
    return key.export({ type: 'pkcs1', format: 'pem' }).toString()
  }
  if (content.includes('BEGIN EC PRIVATE KEY')) {
    return key.export({ type: 'sec1', format: 'pem' }).toString()
  }
  return key.export({ type: 'pkcs8', format: 'pem' }).toString()
}

/* ---------- Format OpenSSH (openssh-key-v1) ---------- */

const MAGIC = Buffer.from('openssh-key-v1\0', 'latin1')

interface CipherSpec {
  /** Nama cipher di Node. */
  node: string
  keyLength: number
  ivLength: number
  /** GCM menaruh tag 16 byte setelah bagian terenkripsi. */
  tagLength: number
}

const CIPHERS: Record<string, CipherSpec> = {
  'aes128-ctr': { node: 'aes-128-ctr', keyLength: 16, ivLength: 16, tagLength: 0 },
  'aes192-ctr': { node: 'aes-192-ctr', keyLength: 24, ivLength: 16, tagLength: 0 },
  'aes256-ctr': { node: 'aes-256-ctr', keyLength: 32, ivLength: 16, tagLength: 0 },
  'aes128-cbc': { node: 'aes-128-cbc', keyLength: 16, ivLength: 16, tagLength: 0 },
  'aes192-cbc': { node: 'aes-192-cbc', keyLength: 24, ivLength: 16, tagLength: 0 },
  'aes256-cbc': { node: 'aes-256-cbc', keyLength: 32, ivLength: 16, tagLength: 0 },
  'aes128-gcm@openssh.com': { node: 'aes-128-gcm', keyLength: 16, ivLength: 12, tagLength: 16 },
  'aes256-gcm@openssh.com': { node: 'aes-256-gcm', keyLength: 32, ivLength: 12, tagLength: 16 }
}

class Reader {
  private offset = 0
  constructor(private readonly data: Buffer) {}

  get position(): number {
    return this.offset
  }

  bytes(length: number): Buffer {
    if (this.offset + length > this.data.length) throw new Error(t('Format private key rusak.'))
    const value = this.data.subarray(this.offset, this.offset + length)
    this.offset += length
    return value
  }

  uint32(): number {
    return this.bytes(4).readUInt32BE(0)
  }

  string(): Buffer {
    return this.bytes(this.uint32())
  }
}

function sshString(value: Buffer | string): Buffer {
  const data = typeof value === 'string' ? Buffer.from(value, 'latin1') : value
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  return Buffer.concat([length, data])
}

function uint32(value: number): Buffer {
  const data = Buffer.alloc(4)
  data.writeUInt32BE(value)
  return data
}

function decryptOpenSsh(content: string, passphrase: string): string {
  const body =
    /-----BEGIN OPENSSH PRIVATE KEY-----([\s\S]+?)-----END OPENSSH PRIVATE KEY-----/.exec(
      content
    )?.[1]
  if (!body) throw new Error(t('Format private key rusak.'))

  const data = Buffer.from(body.replace(/\s+/g, ''), 'base64')
  if (!data.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error(t('Format private key rusak.'))

  const reader = new Reader(data.subarray(MAGIC.length))
  const cipherName = reader.string().toString('latin1')
  const kdfName = reader.string().toString('latin1')
  const kdfOptions = reader.string()
  const count = reader.uint32()
  const publicKeys: Buffer[] = []
  for (let i = 0; i < count; i++) publicKeys.push(reader.string())
  const encrypted = reader.string()

  if (cipherName === 'none') return content

  const spec = CIPHERS[cipherName]
  if (!spec) {
    throw new Error(
      t(
        'Cipher key "{cipher}" belum didukung. Ubah passphrase key dengan: ssh-keygen -p -Z aes256-ctr -f <key>',
        { cipher: cipherName }
      )
    )
  }
  if (kdfName !== 'bcrypt') throw new Error(t('KDF key "{kdf}" belum didukung.', { kdf: kdfName }))

  const kdf = new Reader(kdfOptions)
  const salt = kdf.string()
  const rounds = kdf.uint32()

  const pass = Buffer.from(passphrase, 'utf8')
  const derived = Buffer.alloc(spec.keyLength + spec.ivLength)
  if (bcryptPbkdf(pass, pass.length, salt, salt.length, derived, derived.length, rounds) !== 0) {
    throw new Error(t('Gagal menurunkan kunci dari passphrase.'))
  }
  const key = derived.subarray(0, spec.keyLength)
  const iv = derived.subarray(spec.keyLength)

  let plain: Buffer
  try {
    const decipher = createDecipheriv(spec.node, key, iv)
    if (spec.tagLength) {
      const tag = reader.bytes(spec.tagLength)
      ;(decipher as unknown as { setAuthTag(tag: Buffer): void }).setAuthTag(tag)
    }
    decipher.setAutoPadding(false)
    plain = Buffer.concat([decipher.update(encrypted), decipher.final()])
  } catch {
    // GCM gagal verifikasi tag bila passphrase salah.
    throw new WrongPassphraseError()
  }

  // Dua checkint acak di awal bagian privat harus sama bila passphrase benar.
  if (plain.length < 8 || plain.readUInt32BE(0) !== plain.readUInt32BE(4)) {
    throw new WrongPassphraseError()
  }

  // Tulis ulang dengan cipher "none". Padding bagian privat (kelipatan 16) tetap sah untuk
  // blok 8 byte milik cipher "none".
  const output = Buffer.concat([
    MAGIC,
    sshString('none'),
    sshString('none'),
    sshString(''),
    uint32(publicKeys.length),
    ...publicKeys.map(sshString),
    sshString(plain)
  ])

  const lines = output.toString('base64').match(/.{1,70}/g) ?? []
  return [
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    ...lines,
    '-----END OPENSSH PRIVATE KEY-----',
    ''
  ].join('\n')
}
