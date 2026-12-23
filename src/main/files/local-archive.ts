import { createReadStream, createWriteStream } from 'node:fs'
import { basename, dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { create, Unpack } from 'tar'
import { toMessage } from '@shared/errors'
import { t } from '../app/locale'
import { cancelled } from './chunks'

/**
 * Kemas/buka folder di komputer ini jadi satu file `.tar.gz`, supaya bisa dikirim lewat mesin
 * transfer yang tahan putus. Sengaja tidak memakai tar.exe bawaan Windows: program itu crash
 * saat mengemas nama non-ASCII (é, 日本) dan mengacak nama seperti itu saat membuka arsip dari
 * Linux. Kompresi memakai zlib Node yang asinkron, jadi aplikasi tidak tersendat.
 */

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
    { cwd: dirname(folder), onwarn: (_code, message) => warnings.push(String(message)) },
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
 * Buka `archive` ke `into`. Isi yang tidak bisa dibuat di Windows (misalnya symlink, atau dua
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
  const unpack = new Unpack({
    cwd: into,
    onwarn: (_code, message) => warnings.push(String(message)),
    filter: (path, entry) => {
      if (process.platform !== 'win32') return true
      // Windows tidak membedakan huruf besar/kecil: file kedua akan menimpa yang pertama.
      const key = path.replace(/\/+$/, '').toLowerCase()
      const first = seen.get(key)
      const isDir = 'type' in entry && entry.type === 'Directory'
      if (first !== undefined && first !== path && !isDir) {
        warnings.push(`${path} = ${first}`)
        return false
      }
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
        for await (const chunk of source)
          if (!unpack.write(chunk)) await new Promise<void>((r) => unpack.once('drain', () => r()))
        unpack.end()
        await finished
      },
      { signal }
    )
  } catch (error) {
    if (signal.aborted) throw cancelled()
    throw error
  }
  return summarize(warnings)
}
