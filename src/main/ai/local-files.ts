import { access, open, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, normalize, resolve, sep } from 'node:path'
import { t } from '../app/locale'
import { LOCAL_PC } from './local-pc'

const MAC = process.platform === 'darwin'

/**
 * File di komputer ini, untuk asisten: melihat isi folder/drive dan memilih file
 * yang akan diunggah ke server. Isi file tidak pernah dibaca ke chat.
 */
export const LOCAL_FILE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_local_files',
      description: `Lihat isi folder di komputer pengguna (${LOCAL_PC.os}), tanpa izin: nama, ukuran, dan waktu ubah file. Kosongkan path untuk melihat daftar ${LOCAL_PC.roots}. Boleh juga ${LOCAL_PC.homes}. Pakai untuk menemukan file yang akan diunggah dengan upload_local_file. Isi file tidak dibaca.`,
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: `Folder, misalnya ${LOCAL_PC.folder}. Kosong berarti daftar ${LOCAL_PC.root}.`
          },
          filter: {
            type: 'string',
            description:
              'Opsional: hanya nama yang mengandung teks ini, misalnya ".sql" atau "db_".'
          }
        },
        required: []
      }
    }
  }
] as const

const MAX_ENTRIES = 200

/** Ganti `~` dengan folder home lalu normalkan. Path relatif ditolak. */
export function localPath(raw: unknown, home = homedir()): string {
  let value = String(raw ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
  if (/[\0\n\r]/.test(value)) throw new Error(t('Path berisi karakter yang tidak valid.'))
  // Gaya Windows (~\Downloads) kadang tetap dipakai asisten di macOS/Linux.
  if (sep === '/' && value.startsWith('~\\')) value = value.replace(/\\/g, '/')
  if (value === '~' || /^~[\\/]/.test(value)) value = join(home, value.slice(1))
  // "D:" saja berarti akar drive D.
  if (/^[a-z]:$/i.test(value)) value += sep
  if (!isAbsolute(value))
    throw new Error(
      `Path di komputer ini harus lengkap, misalnya ${LOCAL_PC.file}. Diterima: "${value}".`
    )
  return normalize(resolve(value))
}

const inside = (path: string, dir: string): boolean => {
  const p = normalize(path).toLowerCase()
  const d = normalize(dir)
    .toLowerCase()
    .replace(/[\\/]+$/, '')
  return p === d || p.startsWith(d + sep) || p.startsWith(`${d}/`)
}

/**
 * Alasan path ini tidak boleh disentuh asisten, atau null. Folder berisi kunci SSH dan data
 * rahasia Seasible tidak pernah dikirim ke server lewat asisten.
 */
export function forbiddenLocalPath(
  path: string,
  privateDirs: string[],
  home = homedir(),
  mac = MAC
): string | null {
  if (mac) {
    // Folder yang sama juga terbuka lewat volume data macOS.
    path = path.replace(/^\/System\/Volumes\/Data(?=\/)/i, '')
    if ([join(home, 'Library', 'Keychains'), '/Library/Keychains'].some((d) => inside(path, d)))
      return 'berisi Keychain macOS'
  }
  if (inside(path, join(home, '.ssh'))) return 'berisi kunci SSH pribadi'
  if (privateDirs.some((dir) => inside(path, dir))) return 'berisi data rahasia Seasible'
  if (/[\\/]windows[\\/]system32[\\/]config([\\/]|$)/i.test(path))
    return 'berisi data sistem Windows'
  return null
}

/** Sama seperti `forbiddenLocalPath`, tetapi di macOS symlink ikut diperiksa. */
export async function forbiddenRealPath(
  path: string,
  privateDirs: string[]
): Promise<string | null> {
  const reason = forbiddenLocalPath(path, privateDirs)
  if (reason || !MAC) return reason
  // Disk utama juga muncul di /Volumes sebagai symlink ke "/". Folder rahasianya sendiri pun bisa
  // berupa symlink, misalnya ~/.ssh yang dikelola lewat folder dotfiles.
  const real = (p: string): Promise<string> => realpath(p).catch(() => p)
  const target = await real(path)
  if (inside(target, await real(join(homedir(), '.ssh')))) return 'berisi kunci SSH pribadi'
  return forbiddenLocalPath(target, [...privateDirs, ...(await Promise.all(privateDirs.map(real)))])
}

/** Pesan bila macOS (izin Files and Folders) menolak path ini dibuka, selain itu null. */
export async function macDenied(path: string): Promise<string | null> {
  if (!MAC) return null
  try {
    await (await open(path)).close()
    return null
  } catch (error) {
    if (!/^(EPERM|EACCES)$/.test((error as NodeJS.ErrnoException).code ?? '')) return null
    return `macOS tidak mengizinkan Seasible membuka ${path}. Minta pengguna mengaktifkan izinnya untuk Seasible di System Settings > Privacy & Security > Files and Folders (atau Full Disk Access), lalu coba lagi.`
  }
}

/** Drive yang ada di komputer ini. */
async function drives(): Promise<string[]> {
  if (MAC) {
    const volumes = await readdir('/Volumes', { withFileTypes: true }).catch(() => [])
    // Symlink ke disk utama dilewati karena "/" sudah ada di daftar.
    return ['/', ...volumes.filter((v) => v.isDirectory()).map((v) => `/Volumes/${v.name}`)]
  }
  if (process.platform !== 'win32') return ['/']
  const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  const found = await Promise.all(
    letters.map((l) =>
      access(`${l}:\\`).then(
        () => `${l}:\\`,
        () => null
      )
    )
  )
  return found.filter((d): d is string => Boolean(d))
}

export interface LocalEntry {
  name: string
  type: 'folder' | 'file'
  size?: number
  modified?: string
}

export async function listLocalFiles(
  args: Record<string, unknown>,
  privateDirs: string[]
): Promise<string> {
  const raw = String(args.path ?? '').trim()
  if (!raw) return JSON.stringify({ drives: await drives(), home: homedir() })
  const dir = localPath(raw)
  const forbidden = await forbiddenRealPath(dir, privateDirs)
  if (forbidden) return `Folder ${dir} tidak dibuka lewat asisten karena ${forbidden}.`
  const info = await stat(dir).catch(() => null)
  if (!info) return (await macDenied(dir)) ?? `Folder ${dir} tidak ada di komputer ini.`
  if (!info.isDirectory()) {
    return JSON.stringify({
      path: dir,
      type: 'file',
      size: info.size,
      modified: info.mtime.toISOString()
    })
  }
  const denied = await macDenied(dir)
  if (denied) return denied
  const filter = String(args.filter ?? '')
    .trim()
    .toLowerCase()
  const names = (await readdir(dir, { withFileTypes: true }))
    .filter((d) => !filter || d.name.toLowerCase().includes(filter))
    .filter((d) => d.isDirectory() || d.isFile())
  const entries: LocalEntry[] = await Promise.all(
    names.slice(0, MAX_ENTRIES).map(async (d) => {
      if (d.isDirectory()) return { name: d.name, type: 'folder' as const }
      const s = await stat(join(dir, d.name)).catch(() => null)
      return {
        name: d.name,
        type: 'file' as const,
        size: s?.size,
        modified: s?.mtime.toISOString()
      }
    })
  )
  entries.sort((a, b) =>
    a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1
  )
  return JSON.stringify({
    path: dir,
    entries,
    more: names.length > MAX_ENTRIES ? names.length - MAX_ENTRIES : undefined
  })
}
