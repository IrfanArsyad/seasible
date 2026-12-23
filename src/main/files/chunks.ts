import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import type { Client } from 'ssh2'
import { t } from '../app/locale'

/**
 * Bagian bersama unggah dan unduh ala torrent: file dipecah jadi potongan 8 MB, tiap potongan
 * dicek SHA-256, potongan yang sudah benar dicatat sehingga transfer bisa dilanjutkan setelah
 * koneksi putus atau dibatalkan.
 */

export const MIB = 1024 * 1024
export const CHUNK_SIZE = 8 * MIB
/** Potongan yang dikirim bersamaan dalam satu transfer. */
export const PARALLEL = 4
/** Percobaan menyambung ulang berturut-turut tanpa satu potongan pun berhasil. */
export const MAX_RECONNECTS = 8
/** Potongan yang SHA-256-nya terus berbeda dianggap rusak permanen setelah sekian kali. */
export const CHUNK_RETRIES = 3
export const IDLE_MS = 90_000
/** Galat di server yang tidak akan hilang dengan mencoba ulang. */
export const FATAL = /No space left|Read-only file system|Permission denied|Disk quota/i

/** Koneksi SSH yang dipakai transfer. `asRoot` false: perintah jalan sebagai user login. */
export interface Session {
  client: Client
  password: string | null
  asRoot: boolean
}

export interface Chunk {
  index: number
  start: number
  length: number
}

export interface TransferProgress {
  /** Byte yang sudah sampai (termasuk potongan yang sedang berjalan). */
  bytes: number
  phase: 'sending' | 'verifying'
  /** Catatan singkat, mis. koneksi putus dan menyambung ulang. */
  note?: string
}

/** Galat yang tidak akan hilang dengan mencoba ulang. */
export class FatalTransferError extends Error {}

/** Galat disk di komputer ini (penuh, file hilang, dikunci): menyambung ulang tidak menolong. */
const LOCAL_FATAL = new Set(
  'ENOSPC EDQUOT ENOENT EACCES EPERM EBUSY EIO EROFS EFBIG ENOTDIR EISDIR ENAMETOOLONG'.split(' ')
)
export const isLocalDiskError = (error: unknown): boolean =>
  error instanceof Error &&
  (error as NodeJS.ErrnoException).syscall !== 'connect' &&
  LOCAL_FATAL.has(String((error as NodeJS.ErrnoException).code))

/** Server membatasi jumlah channel per koneksi (MaxSessions); koneksinya sendiri masih baik. */
const CHANNEL_LIMIT = /Channel open failure/i

export function planChunks(size: number, chunkSize = CHUNK_SIZE): Chunk[] {
  const chunks: Chunk[] = []
  for (let start = 0, index = 0; start < size; start += chunkSize, index++)
    chunks.push({ index, start, length: Math.min(chunkSize, size - start) })
  return chunks
}

/** Nama folder staging; sama untuk file yang sama, supaya unggahan bisa dilanjutkan. */
export function stageName(local: string, size: number, mtimeMs: number): string {
  const id = createHash('sha256').update(`${local.toLowerCase()}|${size}|${Math.round(mtimeMs)}`)
  return `.seasible-upload-${id.digest('hex').slice(0, 16)}`
}

/** Potongan yang tercatat selesai (satu nomor per baris). */
export function parseDone(text: string, total: number): Set<number> {
  const done = new Set<number>()
  for (const line of text.split('\n')) {
    const n = Number(line.trim())
    if (line.trim() && Number.isInteger(n) && n >= 0 && n < total) done.add(n)
  }
  return done
}

export function hashRange(path: string, start = 0, length?: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const end = length === undefined ? undefined : start + length - 1
    if (length === 0) return resolve(hash.digest('hex'))
    createReadStream(path, { start, end })
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

export const cancelled = (): Error => new Error(t('Dibatalkan.'))

export const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(cancelled())
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(cancelled())
      },
      { once: true }
    )
  })

/**
 * Pengelola koneksi bersama untuk pekerja paralel: bila koneksi putus, satu pekerja menyambung
 * ulang (dengan jeda makin lama) dan yang lain memakai hasilnya.
 */
export class Reconnector {
  private reconnecting: Promise<Session> | null = null
  /** Percobaan berturut-turut sejak potongan terakhir berhasil. */
  private attempts = 0
  /** Total sambung ulang selama transfer. */
  total = 0

  constructor(
    public session: Session,
    private readonly options: {
      open: () => Promise<Session>
      signal: AbortSignal
      hostName: string
      onWait: (note: string) => void
    }
  ) {}

  /** Panggil setelah sebuah potongan berhasil. */
  succeeded(): void {
    this.attempts = 0
  }

  reconnect(broken: Session): Promise<Session> {
    if (this.session !== broken) return Promise.resolve(this.session)
    this.reconnecting ??= (async () => {
      broken.client.end()
      for (;;) {
        this.attempts++
        this.total++
        if (this.attempts > MAX_RECONNECTS)
          throw new FatalTransferError(
            t('Koneksi ke {host} terus putus ({max} kali percobaan).', {
              host: this.options.hostName,
              max: MAX_RECONNECTS
            })
          )
        const wait = Math.min(30_000, 2_000 * this.attempts)
        this.options.onWait(
          t('koneksi putus, menyambung ulang {n}/{max} dalam {s} detik', {
            n: this.attempts,
            max: MAX_RECONNECTS,
            s: wait / 1000
          })
        )
        await sleep(wait, this.options.signal)
        try {
          this.session = await this.options.open()
          return this.session
        } catch {
          // coba lagi
        }
      }
    })().finally(() => (this.reconnecting = null))
    return this.reconnecting
  }
}

/**
 * Jalankan `work` untuk tiap potongan dengan beberapa pekerja paralel. Koneksi putus disambung
 * ulang lalu potongan diulang; potongan yang hasilnya rusak dikirim ulang sampai batas.
 */
export async function runChunks(
  queue: Chunk[],
  reconnector: Reconnector,
  options: {
    signal: AbortSignal
    work: (chunk: Chunk, session: Session) => Promise<'ok' | 'bad'>
    onDone: (chunk: Chunk) => void
    /** Galat yang langsung menghentikan transfer, selain galat fatal. */
    isFatal?: (error: unknown) => boolean
  }
): Promise<{ resent: number }> {
  const pending = [...queue]
  const failures = new Map<number, number>()
  let resent = 0
  let stopped = false
  let workers = Math.min(PARALLEL, Math.max(1, pending.length))
  const worker = async (): Promise<void> => {
    for (let chunk = pending.shift(); chunk && !stopped; chunk = pending.shift()) {
      for (;;) {
        if (options.signal.aborted) throw cancelled()
        const using = reconnector.session
        try {
          const outcome = await options.work(chunk, using)
          if (outcome === 'ok') {
            reconnector.succeeded()
            options.onDone(chunk)
            break
          }
          // Data rusak di perjalanan: ulangi potongan ini saja.
          resent++
          const count = (failures.get(chunk.index) ?? 0) + 1
          failures.set(chunk.index, count)
          if (count >= CHUNK_RETRIES) {
            stopped = true
            throw new FatalTransferError(
              t('Potongan {n} terus rusak setelah {max} kali dikirim ulang.', {
                n: chunk.index + 1,
                max: CHUNK_RETRIES
              })
            )
          }
        } catch (error) {
          if (
            options.signal.aborted ||
            error instanceof FatalTransferError ||
            isLocalDiskError(error) ||
            options.isFatal?.(error)
          ) {
            stopped = true
            throw error
          }
          // Kurangi pekerja, jangan putuskan koneksi yang masih dipakai pekerja lain.
          if (workers > 1 && error instanceof Error && CHANNEL_LIMIT.test(error.message)) {
            workers--
            pending.unshift(chunk)
            return
          }
          // Koneksi putus atau macet: sambung ulang, lalu ulangi potongan ini.
          await reconnector.reconnect(using)
        }
      }
    }
    workers--
  }
  const results = await Promise.allSettled(Array.from({ length: workers }, worker))
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
  if (failed) throw failed.reason
  return { resent }
}
