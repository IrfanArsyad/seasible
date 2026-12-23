import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { open, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { NoRootError, pullRoot, runRoot, sq } from '../clone/remote'
import { redactSecrets } from '../ai/diagnostics'
import { t } from '../app/locale'
import {
  cancelled,
  CHUNK_SIZE,
  FATAL,
  FatalTransferError,
  hashRange,
  IDLE_MS,
  MIB,
  planChunks,
  Reconnector,
  runChunks,
  type Session,
  type TransferProgress
} from './chunks'

/**
 * Unduh satu file dari server ke komputer ini ala torrent: potongan 8 MB diambil beberapa
 * sekaligus ke file `.seasible-part`, tiap potongan dicocokkan SHA-256-nya dengan hitungan
 * server. Potongan yang sudah benar dicatat di file `.json` di sebelahnya, jadi unduhan yang
 * putus atau dibatalkan bisa dilanjutkan. File akhir baru dipakai setelah SHA-256 seluruh file
 * cocok dengan server.
 */

export interface RemoteEntryStat {
  type: 'file' | 'dir' | 'none' | 'other'
  size: number
  /** Waktu ubah (detik epoch). */
  mtime: number
}

interface PartMeta {
  remote: string
  size: number
  mtime: number
  chunk: number
  done: number[]
}

/** Nama panjang dipotong dan diberi hash: batas nama file 255 karakter termasuk akhiran ini. */
export const partPathFor = (local: string): string => {
  const name = basename(local)
  if (name.length <= 200) return `${local}.seasible-part`
  const id = createHash('sha256').update(name).digest('hex').slice(0, 16)
  return join(dirname(local), `${name.slice(0, 120)}-${id}.seasible-part`)
}
const metaPathFor = (part: string): string => `${part}.json`

export function parseStat(text: string): RemoteEntryStat {
  const [type = 'none', size = '0', mtime = '0'] = text.trim().split(/\s+/)
  return {
    type: type === 'file' || type === 'dir' || type === 'other' ? type : 'none',
    size: Number(size) || 0,
    mtime: Number(mtime) || 0
  }
}

export async function statRemote(
  session: Session,
  path: string,
  signal: AbortSignal
): Promise<RemoteEntryStat> {
  const result = await runRoot(
    session.client,
    [
      `F=${sq(path)}`,
      'if [ -d "$F" ]; then echo "dir 0 $(stat -c %Y "$F")"',
      'elif [ -f "$F" ]; then echo "file $(stat -c \'%s %Y\' "$F")"',
      'elif [ -e "$F" ]; then echo "other 0 0"',
      'else echo "none 0 0"; fi'
    ].join('\n'),
    session.password,
    { timeoutMs: 60_000, signal, asRoot: session.asRoot }
  )
  return parseStat(result.stdout)
}

/** Potongan yang sudah tersimpan dari unduhan sebelumnya untuk file server yang sama persis. */
export async function resumableChunks(
  part: string,
  remote: { path: string; size: number; mtime: number }
): Promise<Set<number>> {
  try {
    const meta = JSON.parse(await readFile(metaPathFor(part), 'utf8')) as PartMeta
    const handle = await open(part, 'r')
    await handle.close()
    if (
      meta.remote === remote.path &&
      meta.size === remote.size &&
      meta.mtime === remote.mtime &&
      meta.chunk === CHUNK_SIZE &&
      Array.isArray(meta.done)
    ) {
      const total = planChunks(remote.size).length
      return new Set(meta.done.filter((n) => Number.isInteger(n) && n >= 0 && n < total))
    }
  } catch {
    // Belum pernah diunduh atau catatan rusak: mulai dari awal.
  }
  return new Set()
}

export async function discardPart(part: string): Promise<void> {
  await rm(part, { force: true })
  await rm(metaPathFor(part), { force: true })
}

export interface DownloadResult {
  sha256: string
  reconnects: number
  resent: number
  resumedBytes: number
  seconds: number
}

export async function receiveFile(
  first: Session,
  job: {
    remotePath: string
    size: number
    mtime: number
    /** File sementara di komputer ini (`partPathFor(tujuan)`). */
    part: string
    hostName: string
    signal: AbortSignal
    open: () => Promise<Session>
    onProgress: (progress: TransferProgress) => void
  }
): Promise<DownloadResult> {
  const { remotePath, size, part, signal } = job
  const chunks = planChunks(size)
  const started = Date.now()
  const done = await resumableChunks(part, { path: remotePath, size, mtime: job.mtime })
  if (!done.size) {
    await writeFile(part, '')
  }
  const meta = (): PartMeta => ({
    remote: remotePath,
    size,
    mtime: job.mtime,
    chunk: CHUNK_SIZE,
    done: [...done].sort((a, b) => a - b)
  })
  await writeFile(metaPathFor(part), JSON.stringify(meta()))
  const resumedBytes = chunks.filter((c) => done.has(c.index)).reduce((n, c) => n + c.length, 0)

  const inflight = new Map<number, number>()
  let doneBytes = resumedBytes
  let lastReport = 0
  const report = (force = false, note?: string): void => {
    const now = Date.now()
    if (!force && now - lastReport < 250) return
    lastReport = now
    let bytes = doneBytes
    for (const b of inflight.values()) bytes += b
    job.onProgress({ bytes: Math.min(bytes, size), phase: 'sending', note })
  }
  report(true)
  const reconnector = new Reconnector(first, {
    open: job.open,
    signal,
    hostName: job.hostName,
    onWait: (note) => report(true, note)
  })
  // Catatan potongan ditulis berurutan supaya tidak saling menimpa.
  let saving = Promise.resolve()
  const saveMeta = (): Promise<void> =>
    (saving = saving.then(() => writeFile(metaPathFor(part), JSON.stringify(meta()))))

  try {
    const { resent } = await runChunks(
      chunks.filter((c) => !done.has(c.index)),
      reconnector,
      {
        signal,
        isFatal: (error) => error instanceof NoRootError,
        onDone: (chunk) => {
          doneBytes += chunk.length
          report()
        },
        work: async (chunk, using) => {
          const block = chunk.start / MIB
          const count = Math.ceil(chunk.length / MIB)
          const read = `dd if="$F" bs=1M skip=${block} count=${count} iflag=fullblock status=none | head -c ${chunk.length}`
          const script = [
            `F=${sq(remotePath)}`,
            '[ -r "$F" ] || { echo "@@missing" >&2; exit 3; }',
            read,
            `echo "@@sha $(${read} | sha256sum | cut -d" " -f1)" >&2`
          ].join('\n')
          inflight.set(chunk.index, 0)
          try {
            const result = await pullRoot(
              {
                client: using.client,
                command: script,
                password: using.password,
                asRoot: using.asRoot
              },
              createWriteStream(part, { flags: 'r+', start: chunk.start }),
              {
                signal,
                idleMs: IDLE_MS,
                onBytes: (bytes) => {
                  inflight.set(chunk.index, bytes)
                  report()
                }
              }
            )
            const stderr = result.source.stderr
            if (stderr.includes('@@missing'))
              throw new FatalTransferError(
                t('{path} tidak ada lagi atau tidak bisa dibaca di server.', { path: remotePath })
              )
            const expected = /@@sha ([0-9a-f]{64})/.exec(stderr)?.[1]
            if (!expected) {
              const err = redactSecrets(stderr.trim().slice(-500))
              if (FATAL.test(err))
                throw new FatalTransferError(t('Server menolak: {error}', { error: err }))
              throw new Error(
                err ||
                  t('Potongan {n} gagal (kode {code}).', {
                    n: chunk.index + 1,
                    code: result.source.code
                  })
              )
            }
            if (result.bytes !== chunk.length) return 'bad'
            const actual = await hashRange(part, chunk.start, chunk.length)
            if (actual !== expected) return 'bad'
            done.add(chunk.index)
            await saveMeta()
            return 'ok'
          } finally {
            inflight.delete(chunk.index)
          }
        }
      }
    )

    /* ---------- cek seluruh file ---------- */
    job.onProgress({ bytes: size, phase: 'verifying' })
    await truncate(part, size)
    const [local, checked] = await Promise.all([hashRange(part), remoteCheck()])
    const [, nowSize, nowMtime, remoteSha] =
      /^(\d+) (\d+)\n([0-9a-f]{64})/.exec(checked) ?? ([] as string[])
    // Hanya isi yang menentukan: log yang bertambah selama diunduh tetap sah.
    if (remoteSha !== local) {
      await discardPart(part)
      throw new FatalTransferError(
        Number(nowSize) !== size || Number(nowMtime) !== job.mtime
          ? t('{path} berubah di server selama diunduh. Unduh ulang.', { path: remotePath })
          : t('Hasil unduhan tidak cocok dengan file di server, jadi dibuang. Unduh ulang.')
      )
    }
    await rm(metaPathFor(part), { force: true })
    return {
      sha256: local,
      reconnects: reconnector.total,
      resent,
      resumedBytes,
      seconds: Math.max(1, (Date.now() - started) / 1000)
    }
  } finally {
    await saving.catch(() => undefined)
    reconnector.session.client.end()
  }

  /**
   * Checksum server untuk sepanjang `size` byte pertama. Koneksi yang putus di sini disambung
   * ulang: hasil unduhan yang sudah lengkap tidak boleh dibuang karena jaringan.
   */
  async function remoteCheck(): Promise<string> {
    for (;;) {
      if (signal.aborted) throw cancelled()
      const using = reconnector.session
      try {
        const { stdout } = await runRoot(
          using.client,
          `F=${sq(remotePath)}; stat -c '%s %Y' "$F"; head -c ${size} "$F" | sha256sum | cut -d" " -f1; echo "@@done"`,
          using.password,
          { timeoutMs: 60 * 60_000, signal, asRoot: using.asRoot }
        )
        if (stdout.includes('@@done')) return stdout
      } catch (error) {
        if (signal.aborted || error instanceof NoRootError) throw error
      }
      await reconnector.reconnect(using)
    }
  }
}
