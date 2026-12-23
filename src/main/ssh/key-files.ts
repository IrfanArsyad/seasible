import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { tk } from '@shared/i18n'
import type { SshKeyFile } from '@shared/types'
import { t } from '../app/locale'
import { SshIssueError } from './issue'
import { decryptPrivateKey, WrongPassphraseError } from './key-decrypt'
import { expandLocalPath, localSshDir } from './local-paths'
import { convertPpk, isPuttyKey, ppkIsEncrypted } from './ppk'

const NOT_KEYS = /^(known_hosts.*|authorized_keys.*|config|environment)$|\.pub$/
const MAX_KEY_SIZE = 32 * 1024

/** Buang BOM dan baris kosong di awal yang kadang ditambahkan editor Windows. */
function cleanKeyText(content: string): string {
  return content.replace(/^\uFEFF/, '').trimStart()
}

function looksLikePrivateKey(content: string): boolean {
  const text = cleanKeyText(content)
  return text.startsWith('-----BEGIN') && text.includes('PRIVATE KEY-----')
}

/** Private key yang bisa dipakai: format OpenSSH/PEM, atau PuTTY (.ppk) yang dikonversi. */
const isKeyFile = (content: string): boolean => looksLikePrivateKey(content) || isPuttyKey(content)

/** Deteksi passphrase untuk format PEM lama, format OpenSSH baru, dan PuTTY (.ppk). */
export function isEncryptedKey(content: string): boolean {
  if (isPuttyKey(content)) return ppkIsEncrypted(content)
  if (content.includes('ENCRYPTED')) return true

  const body = /-----BEGIN OPENSSH PRIVATE KEY-----([\s\S]+?)-----END/.exec(content)?.[1]
  if (!body) return false

  const data = Buffer.from(body.replace(/\s+/g, ''), 'base64')
  const magic = 'openssh-key-v1\0'
  if (data.length < magic.length + 4 || data.toString('latin1', 0, magic.length) !== magic)
    return false

  const length = data.readUInt32BE(magic.length)
  const cipher = data.toString('latin1', magic.length + 4, magic.length + 4 + length)
  return cipher !== 'none'
}

function describeKey(path: string, name: string, content: string): SshKeyFile | null {
  if (!isKeyFile(content)) return null
  const putty = isPuttyKey(content)
  return {
    path,
    name,
    encrypted: isEncryptedKey(content),
    ...(putty ? { format: 'ppk' as const } : {})
  }
}

/**
 * Periksa file key yang dipilih lewat dialog. Error bila file bukan private key, supaya
 * salah pilih (mis. file .pub) langsung ketahuan.
 */
export async function inspectKeyFile(path: string): Promise<SshKeyFile> {
  const { fullPath, content } = await readKeyFile(path)
  return describeKey(fullPath, basename(fullPath), content)!
}

/** Daftar private key di ~/.ssh. File yang bukan key dilewati tanpa error. */
export async function listPrivateKeys(): Promise<SshKeyFile[]> {
  const dir = localSshDir()
  let entries: string[]
  try {
    entries = await readdir(dir)
  } catch {
    return []
  }

  const keys = await Promise.all(
    entries
      .filter((name) => !NOT_KEYS.test(name))
      .map(async (name): Promise<SshKeyFile | null> => {
        const path = join(dir, name)
        try {
          const info = await stat(path)
          if (!info.isFile() || info.size > MAX_KEY_SIZE) return null
          const content = await readFile(path, 'utf8')
          return describeKey(path, name, content)
        } catch {
          return null
        }
      })
  )

  return keys
    .filter((k): k is SshKeyFile => k !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
}

const encryptedCache = new Map<string, { mtimeMs: number; encrypted: boolean }>()

/**
 * Apakah key di path ini dilindungi passphrase. Hasilnya diingat sampai file berubah,
 * karena dipanggil setiap daftar host dibaca. File yang tidak terbaca dianggap tidak terkunci;
 * masalahnya dilaporkan saat key benar-benar dipakai.
 */
export async function keyIsEncrypted(path: string): Promise<boolean> {
  const fullPath = expandLocalPath(path)
  try {
    const { mtimeMs } = await stat(fullPath)
    const cached = encryptedCache.get(fullPath)
    if (cached?.mtimeMs === mtimeMs) return cached.encrypted
    const encrypted = isEncryptedKey(await readFile(fullPath, 'utf8'))
    encryptedCache.set(fullPath, { mtimeMs, encrypted })
    return encrypted
  } catch {
    return false
  }
}

/** Petunjuk tempat mengisi passphrase, beda untuk host inventory dan control node. */
export const PASSPHRASE_FIX_HOST = tk('Isi passphrase di Inventory, menu Edit host.')
export const PASSPHRASE_FIX_CONTROL_NODE = tk(
  'Isi passphrase key di Settings, bagian control node.'
)

async function readKeyFile(path: string): Promise<{ fullPath: string; content: string }> {
  const fullPath = expandLocalPath(path)
  let content: string
  try {
    content = await readFile(fullPath, 'utf8')
  } catch (error) {
    throw new Error(t('Private key tidak bisa dibaca: {path}', { path: fullPath }), {
      cause: error
    })
  }
  if (/^ssh-\S+ AAAA/.test(cleanKeyText(content)))
    throw new Error(
      t('File {name} adalah public key. Pilih file private key-nya.', { name: basename(fullPath) })
    )
  if (!isKeyFile(content))
    throw new Error(t('File {name} bukan private key.', { name: basename(fullPath) }))
  return { fullPath, content: cleanKeyText(content) }
}

const unlockedKeys = new Map<string, Promise<string>>()

/**
 * Buka key menjadi format OpenSSH tanpa passphrase; .ppk ikut dikonversi. Membuka key sengaja
 * dibuat lambat (bcrypt pada OpenSSH, Argon2 pada .ppk versi 3) dan dibutuhkan setiap koneksi
 * SSH, jadi hasilnya diingat selama aplikasi terbuka, seperti ssh-agent. Berlaku selama isi file
 * dan passphrase sama; kuncinya hash, bukan passphrase itu sendiri.
 */
function unlockKey(
  fullPath: string,
  content: string,
  passphrase: string | null | undefined
): Promise<string> {
  const id = createHash('sha256')
    .update(`${fullPath.toLowerCase()}\0${passphrase ?? ''}\0${content}`)
    .digest('hex')
  const known = unlockedKeys.get(id)
  if (known) return known
  const task = isPuttyKey(content)
    ? convertPpk(content, passphrase)
    : decryptPrivateKey(content, passphrase ?? '')
  if (unlockedKeys.size >= 32) unlockedKeys.clear()
  unlockedKeys.set(id, task)
  // Yang gagal (passphrase salah) tidak diingat.
  task.catch(() => unlockedKeys.delete(id))
  return task
}

/** Pastikan passphrase membuka key. Dipanggil saat host disimpan. */
export async function verifyPassphrase(path: string, passphrase: string): Promise<void> {
  const { fullPath, content } = await readKeyFile(path)
  if (!isEncryptedKey(content)) {
    throw new Error(
      t('Key {name} tidak memakai passphrase. Kosongkan kolom passphrase.', {
        name: basename(fullPath)
      })
    )
  }
  try {
    await unlockKey(fullPath, content, passphrase)
  } catch (error) {
    if (error instanceof WrongPassphraseError) {
      throw new Error(t('Passphrase untuk key {name} salah.', { name: basename(fullPath) }), {
        cause: error
      })
    }
    throw error
  }
}

/**
 * Baca private key untuk diunggah ke control node.
 * Key berpassphrase dibuka dulu di komputer ini, jadi yang diunggah adalah salinan tanpa
 * passphrase yang hanya hidup selama run. Baris CRLF diubah ke LF dan diakhiri baris baru,
 * karena OpenSSH di Linux menolak format lain.
 */
export async function readPrivateKey(
  path: string,
  passphrase?: string | null,
  fixHint: string = PASSPHRASE_FIX_HOST
): Promise<string> {
  const { fullPath, content: raw } = await readKeyFile(path)
  const name = basename(fullPath)
  let content = raw

  if (isEncryptedKey(raw)) {
    if (!passphrase) {
      throw new SshIssueError(
        'passphrase',
        `${t('Key {name} memakai passphrase.', { name })} ${t(fixHint)}`
      )
    }
    try {
      content = await unlockKey(fullPath, raw, passphrase)
    } catch (error) {
      if (error instanceof WrongPassphraseError) {
        throw new SshIssueError(
          'passphrase',
          `${t('Passphrase untuk key {name} salah.', { name })} ${t(fixHint)}`,
          { cause: error }
        )
      }
      throw error
    }
  } else if (isPuttyKey(raw)) {
    content = await unlockKey(fullPath, raw, null)
  }

  const normalized = content.replace(/\r\n/g, '\n')
  return normalized.endsWith('\n') ? normalized : `${normalized}\n`
}
