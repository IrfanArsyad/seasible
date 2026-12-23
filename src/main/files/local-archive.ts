import { createReadStream, createWriteStream } from 'node:fs'
import { basename, dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { create, Unpack } from 'tar'
import { toMessage } from '@shared/errors'
import { t } from '../app/locale'
import { cancelled } from './chunks'
import { composedName, windowsName } from './names'

/**
 * Kemas/buka folder di komputer ini jadi satu file `.tar.gz`, supaya bisa dikirim lewat mesin
 * transfer yang tahan putus. Sengaja tidak memakai tar.exe bawaan Windows: program itu crash
 * saat mengemas nama non-ASCII (é, 日本) dan mengacak nama seperti itu saat membuka arsip dari
 * Linux. Kompresi memakai zlib Node yang asinkron, jadi aplikasi tidak tersendat.
 */

const DISK_FULL = new Set(['ENOSPC', 'EDQUOT'])

const safeSegment = (name: string): string =>
  name === '' || name === '.' || name === '..' ? name : windowsName(name)

/** File yang dibuat Finder sendiri (setelan tampilan folder dan atribut), bukan isi pengguna. */
const FINDER_FILE = /\/(\.DS_Store|\._[^/]*)$/

/** Dua nama dengan kunci yang sama menempati file yang sama di disk komputer ini. */
const diskKey = (path: string): string => composedName(path).toLowerCase()

/** Ringkas peringatan jadi satu kalimat: beberapa yang pertama dan jumlah sisanya. */
function summarize(warnings: string[]): string | null {
  if (!warnings.length) return null
  const shown = warnings.slice(0, 3).join('; ')
  return warnings.length > 3 ? `${shown} (+${warnings.length - 3})` : shown
}

/**
 * Kemas `folder` jadi `archive` dengan nama folder sebagai akar isinya. Mengembalikan peringatan
 * bila sebagian isi dilewati (misalnya tidak bisa dibaca).
 */
export async function packFolder(
  folder: string,
  archive: string,
  signal: AbortSignal
): Promise<string | null> {
  const name = basename(folder)
  if (!name) throw new Error(t('Pilih sebuah folder, bukan seluruh drive.'))
  const warnings: string[] = []
  // Awalan ./ supaya nama yang diawali @ atau - tidak dianggap opsi.
  const pack = create(
    {
      cwd: dirname(folder),
      onwarn: (_code, message) => warnings.push(String(message)),
      filter: (path) => process.platform !== 'darwin' || !FINDER_FILE.test(path),
      onWriteEntry: (entry) => {
        entry.path = composedName(entry.path)
        if (entry.linkpath) entry.linkpath = composedName(entry.linkpath)
      }
    },
    [`./${name}`]
  )
  try {
    await pipeline(Readable.from(pack), createGzip({ level: 6 }), createWriteStream(archive), {
      signal
    })
  } catch (error) {
    if (signal.aborted) throw cancelled()
    throw new Error(t('Gagal mengemas folder: {error}', { error: toMessage(error) }), {
      cause: error
    })
  }
  return summarize(warnings)
}

/**
 * Buka `archive` ke `into`. Isi yang tidak bisa dibuat di komputer ini (misalnya symlink, atau dua
 * nama yang hanya beda huruf besar/kecil) dilewati dan dikembalikan sebagai peringatan, tanpa
 * menggagalkan seluruh unduhan.
 */
export async function unpackArchive(
  archive: string,
  into: string,
  signal: AbortSignal
): Promise<string | null> {
  const warnings: string[] = []
  const seen = new Map<string, string>()
  /** Folder yang dilewati karena bentrok dengan file; isinya ikut dilewati. */
  const blocked: string[] = []
  const files = new Set<string>()
  let full: Error | null = null
  const unpack = new Unpack({
    cwd: into,
    onwarn: (_code, message, data) => {
      // Disk penuh bukan "sebagian dilewati": semua isi berikutnya akan hilang atau terpotong.
      if (data instanceof Error && DISK_FULL.has(String((data as NodeJS.ErrnoException).code)))
        full ??= data
      warnings.push(String(message))
    },
    filter: (original, entry) => {
      if (process.platform === 'linux') return true
      // Nama seperti "nul" atau "foo." bisa dibuat tetapi tidak bisa dihapus lagi dari Explorer.
      const path =
        process.platform === 'win32' ? original.split('/').map(safeSegment).join('/') : original
      if (path !== original && 'type' in entry) {
        entry.path = path
        warnings.push(`${original} → ${path}`)
      }
      if (blocked.some((dir) => diskKey(path).startsWith(dir))) return false
      // Windows dan macOS tidak membedakan huruf besar/kecil: file kedua menimpa yang pertama.
      const key = diskKey(path.replace(/\/+$/, ''))
      const first = seen.get(key)
      const isDir = 'type' in entry && entry.type === 'Directory'
      if (first !== undefined && (isDir ? files.has(key) : first !== path)) {
        warnings.push(`${path} = ${first}`)
        if (isDir) blocked.push(`${key}/`)
        return false
      }
      if (!isDir) files.add(key)
      seen.set(key, path)
      return true
    }
  })
  const finished = new Promise<void>((resolve, reject) => {
    unpack.on('close', () => resolve())
    unpack.on('error', reject)
  })
  finished.catch(() => undefined)
  try {
    await pipeline(
      createReadStream(archive),
      createGunzip(),
      async (source: AsyncIterable<Buffer>) => {
        for await (const chunk of source) {
          if (full) throw full
          if (!unpack.write(chunk)) await new Promise<void>((r) => unpack.once('drain', () => r()))
        }
        unpack.end()
        await finished
        if (full) throw full
      },
      { signal }
    )
  } catch (error) {
    if (signal.aborted) throw cancelled()
    if (error === full)
      throw new Error(t('Disk komputer ini penuh saat membuka folder. Kosongkan lalu lanjutkan.'), {
        cause: error
      })
    throw error
  }
  return summarize(warnings)
}
