import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { SshKeyFile } from '@shared/types'
import { SshIssueError } from './issue'
import { decryptPrivateKey, WrongPassphraseError } from './key-decrypt'
import { expandLocalPath, localSshDir } from './local-paths'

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

const isPuttyKey = (content: string): boolean =>
  cleanKeyText(content).startsWith('PuTTY-User-Key-File')

/** Deteksi passphrase untuk format PEM lama maupun format OpenSSH baru. */
export function isEncryptedKey(content: string): boolean {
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
          if (!looksLikePrivateKey(content)) return null
          return { path, name, encrypted: isEncryptedKey(content) }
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
export const PASSPHRASE_FIX_HOST = 'Isi passphrase di Inventory, menu Edit host.'
export const PASSPHRASE_FIX_CONTROL_NODE = 'Isi passphrase key di Settings, bagian control node.'

async function readKeyFile(path: string): Promise<{ fullPath: string; content: string }> {
  const fullPath = expandLocalPath(path)
  let content: string
  try {
    content = await readFile(fullPath, 'utf8')
  } catch (error) {
    throw new Error(`Private key tidak bisa dibaca: ${fullPath}`, { cause: error })
  }
  if (isPuttyKey(content)) {
    throw new Error(
      `Key ${basename(fullPath)} berformat PuTTY (.ppk). Buka PuTTYgen, Load key ini, pilih Conversions › Export OpenSSH key, lalu pakai file hasilnya.`
    )
  }
  if (!looksLikePrivateKey(content))
    throw new Error(`File ${basename(fullPath)} bukan private key.`)
  return { fullPath, content: cleanKeyText(content) }
}

/** Pastikan passphrase membuka key. Dipanggil saat host disimpan. */
export async function verifyPassphrase(path: string, passphrase: string): Promise<void> {
  const { fullPath, content } = await readKeyFile(path)
  if (!isEncryptedKey(content)) {
    throw new Error(
      `Key ${basename(fullPath)} tidak memakai passphrase. Kosongkan kolom passphrase.`
    )
  }
  try {
    decryptPrivateKey(content, passphrase)
  } catch (error) {
    if (error instanceof WrongPassphraseError) {
      throw new Error(`Passphrase untuk key ${basename(fullPath)} salah.`, { cause: error })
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
      throw new SshIssueError('passphrase', `Key ${name} memakai passphrase. ${fixHint}`)
    }
    try {
      content = decryptPrivateKey(raw, passphrase)
    } catch (error) {
      if (error instanceof WrongPassphraseError) {
        throw new SshIssueError('passphrase', `Passphrase untuk key ${name} salah. ${fixHint}`, {
          cause: error
        })
      }
      throw error
    }
  }

  const normalized = content.replace(/\r\n/g, '\n')
  return normalized.endsWith('\n') ? normalized : `${normalized}\n`
}
