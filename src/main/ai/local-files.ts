import { access, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, normalize, resolve, sep } from 'node:path'
import { t } from '../app/locale'

/**
 * File di komputer ini (Windows), untuk asisten: melihat isi folder/drive dan memilih file
 * yang akan diunggah ke server. Isi file tidak pernah dibaca ke chat.
 */
export const LOCAL_FILE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_local_files',
      description:
        'Lihat isi folder di komputer pengguna (Windows), tanpa izin: nama, ukuran, dan waktu ubah file. Kosongkan path untuk melihat daftar drive (C:\\, D:\\, ...). Boleh juga "~", "~\\Downloads", "~\\Desktop". Pakai untuk menemukan file yang akan diunggah dengan upload_local_file. Isi file tidak dibaca.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Folder, misalnya D:\\lokasi-backup. Kosong berarti daftar drive.'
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
  if (value === '~' || /^~[\\/]/.test(value)) value = join(home, value.slice(1))
  // "D:" saja berarti akar drive D.
  if (/^[a-z]:$/i.test(value)) value += sep
  if (!isAbsolute(value))
    throw new Error(
      `Path di komputer ini harus lengkap, misalnya D:\\backup\\db.sql.gz. Diterima: "${value}".`
    )
  return normalize(resolve(value))
}

const inside = (path: string, dir: string): boolean => {
  const p = path.toLowerCase()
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
  home = homedir()
): string | null {
  if (inside(path, join(home, '.ssh'))) return 'berisi kunci SSH pribadi'
  if (privateDirs.some((dir) => inside(path, dir))) return 'berisi data rahasia Seasible'
  if (/[\\/]windows[\\/]system32[\\/]config([\\/]|$)/i.test(path))
    return 'berisi data sistem Windows'
  return null
}

/** Drive yang ada di komputer ini. */
async function drives(): Promise<string[]> {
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
  const forbidden = forbiddenLocalPath(dir, privateDirs)
  if (forbidden) return `Folder ${dir} tidak dibuka lewat asisten karena ${forbidden}.`
  const info = await stat(dir).catch(() => null)
  if (!info) return `Folder ${dir} tidak ada di komputer ini.`
  if (!info.isDirectory()) {
    return JSON.stringify({
      path: dir,
      type: 'file',
      size: info.size,
      modified: info.mtime.toISOString()
    })
  }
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
