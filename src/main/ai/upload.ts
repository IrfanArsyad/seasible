import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { NoRootError, pushRoot, runRoot, sq } from '../clone/remote'
import { redactSecrets } from './diagnostics'
import { forbiddenLocalPath, localPath } from './local-files'
import {
  CRITICAL_FILE,
  cleanPath,
  DENIED,
  findHost,
  formatBytes,
  open,
  OWNER,
  type ServerToolContext,
  type Side,
  sh,
  SYSTEM_AREA
} from './server-shared'

/**
 * Unggah file dari komputer ini ke server ala torrent: file dipecah jadi potongan 8 MB,
 * tiap potongan dikirim (beberapa sekaligus), lalu SHA-256-nya dicek di server. Potongan yang
 * sudah benar dicatat di server, jadi saat koneksi putus aplikasi menyambung ulang sendiri dan
 * hanya mengirim potongan yang belum ada. Unggahan yang dibatalkan bisa dilanjutkan nanti.
 * File tujuan baru muncul setelah SHA-256 seluruh file cocok.
 */

const MIB = 1024 * 1024
export const CHUNK_SIZE = 8 * MIB
const PARALLEL = 4
/** Percobaan menyambung ulang berturut-turut tanpa satu potongan pun berhasil. */
const MAX_RECONNECTS = 8
/** Potongan yang SHA-256-nya terus berbeda dianggap rusak permanen setelah sekian kali. */
const CHUNK_RETRIES = 3
const IDLE_MS = 90_000
/** Galat di server yang tidak akan hilang dengan mencoba ulang. */
const FATAL = /No space left|Read-only file system|Permission denied|Disk quota/i

export interface Chunk {
  index: number
  start: number
  length: number
}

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

/** Potongan yang tercatat selesai di file `done` server (satu nomor per baris). */
export function parseDone(text: string, total: number): Set<number> {
  const done = new Set<number>()
  for (const line of text.split('\n')) {
    const n = Number(line.trim())
    if (line.trim() && Number.isInteger(n) && n >= 0 && n < total) done.add(n)
  }
  return done
}

function hashRange(path: string, start = 0, length?: number): Promise<string> {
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

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('Dibatalkan.'))
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new Error('Dibatalkan.'))
      },
      { once: true }
    )
  })

class FatalUploadError extends Error {}

export async function uploadLocalFile(
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  const local = localPath(args.local_path)
  const forbidden = forbiddenLocalPath(local, ctx.privateDirs ?? [])
  if (forbidden) return `File ${local} tidak diunggah lewat asisten karena ${forbidden}.`
  const info = await stat(local).catch(() => null)
  if (!info) return `File ${local} tidak ada di komputer ini. Cek dengan list_local_files.`
  if (info.isDirectory())
    return `${local} adalah folder. Kompres dulu jadi satu file (.zip atau .tar.gz), lalu unggah file itu.`
  if (!info.isFile()) return `${local} bukan file biasa.`

  const host = await findHost(ctx.inventory, args.host)
  const rawRemote = String(args.remote_path ?? '').trim()
  const wantsDir = /\/$/.test(rawRemote)
  const remote = cleanPath(rawRemote)
  if (/^\/(proc|sys|dev|run)(\/|$)/.test(remote)) return `Tujuan ${remote} bukan lokasi file biasa.`
  const overwrite = args.overwrite === true
  const mode = String(args.mode ?? '').trim()
  if (mode && !/^[0-7]{3,4}$/.test(mode)) return `Mode "${mode}" tidak valid. Contoh: 0640.`
  const owner = String(args.owner ?? '').trim()
  if (owner && !OWNER.test(owner)) return `Owner "${owner}" tidak valid. Contoh: www-data:www-data.`

  const name = basename(local)
  const size = info.size
  const chunks = planChunks(size)
  const stage = stageName(local, size, info.mtimeMs)
  let summary = `Unggah ${name} → ${host.name}`
  ctx.progress(`Memeriksa ${host.name}:${remote}`, 'running')

  let side: Side = await open(ctx, host)
  try {
    // Path akhir, file lama, ruang disk, dan potongan yang sudah ada dari unggahan sebelumnya.
    const probe = await sh(
      side,
      [
        `T=${sq(remote)}`,
        wantsDir ? 'D=1' : '[ -d "$T" ] && D=1 || D=0',
        `if [ "$D" = 1 ]; then F="$T/"${sq(name)}; else F="$T"; fi`,
        'echo "$F"',
        'if [ -d "$F" ]; then echo dir; elif [ -e "$F" ]; then echo "file $(stat -c %s "$F")"; else echo none; fi',
        'p=$(dirname "$F"); while [ ! -e "$p" ]; do p=$(dirname "$p"); done',
        `df -Pk "$p" | awk 'NR==2{print $4}'`,
        `S="$(dirname "$F")/"${sq(stage)}`,
        'echo "$S"',
        `if [ "$(cat "$S/meta" 2>/dev/null)" = ${sq(`${size} ${CHUNK_SIZE}`)} ]; then cat "$S/done" 2>/dev/null; fi`
      ].join('\n'),
      ctx
    )
    const lines = probe.stdout.trim().split('\n')
    const [finalPath = remote, state = 'none', freeRaw = '0', stagePath = ''] = lines
    if (!stagePath.startsWith('/')) throw new Error('Gagal membaca tujuan di server.')
    const done = parseDone(lines.slice(4).join('\n'), chunks.length)
    const resumedBytes = chunks.filter((c) => done.has(c.index)).reduce((n, c) => n + c.length, 0)
    summary = `Unggah ${name} → ${host.name}:${finalPath}`

    if (state === 'dir') {
      ctx.progress(summary, 'error')
      return `${finalPath} di ${host.name} adalah folder. Pakai path file atau folder lain.`
    }
    const existing = state.startsWith('file') ? Number(state.split(' ')[1] ?? 0) : null
    if (existing !== null && !overwrite) {
      ctx.progress(summary, 'error')
      return `${finalPath} sudah ada di ${host.name} (${formatBytes(existing)}). Tidak ditimpa. Pakai nama lain, atau ulangi dengan overwrite: true bila pengguna memang ingin menggantinya.`
    }
    const freeBytes = (Number(freeRaw) || 0) * 1024
    const needed = size - resumedBytes
    if (freeBytes && needed > freeBytes * 0.95) {
      ctx.progress(`Disk ${host.name} tidak cukup`, 'error')
      return `Disk ${host.name} tidak cukup: perlu ${formatBytes(needed)} lagi, tersedia ${formatBytes(freeBytes)}.`
    }

    const reasons: string[] = []
    if (existing !== null) reasons.push(`menimpa file yang sudah ada (${formatBytes(existing)})`)
    if (SYSTEM_AREA.test(finalPath) || CRITICAL_FILE.test(finalPath))
      reasons.push('menulis ke folder sistem')
    const allowed = await ctx.approve({
      title: 'Unggah file dari komputer ini ke',
      command: [
        `dari    ${local} (${formatBytes(size)})`,
        `ke      ${host.name}:${finalPath}${existing !== null ? ' (ditimpa)' : ''}`,
        resumedBytes
          ? `lanjut  ${formatBytes(resumedBytes)} (${Math.floor((resumedBytes / size) * 100)}%) sudah ada dari unggahan sebelumnya`
          : '',
        `cara    ${chunks.length} potongan 8 MB, tiap potongan dicek SHA-256, otomatis menyambung ulang bila koneksi putus`,
        [mode && `mode ${mode}`, owner && `pemilik ${owner}`].filter(Boolean).join(', ')
      ]
        .filter(Boolean)
        .join('\n'),
      target: host.name,
      asRoot: true,
      reason: reasons.join(' dan ')
    })
    if (!allowed) {
      ctx.progress(summary, 'denied')
      return DENIED
    }

    // Hash seluruh file dihitung sambil mengirim, untuk pemeriksaan akhir.
    const fullHash = hashRange(local)
    fullHash.catch(() => undefined)
    await sh(
      side,
      `mkdir -p ${sq(stagePath)} && echo ${sq(`${size} ${CHUNK_SIZE}`)} > ${sq(`${stagePath}/meta`)}`,
      ctx
    )

    /* ---------- kirim potongan ---------- */
    const inflight = new Map<number, number>()
    let doneBytes = resumedBytes
    let lastReport = 0
    let reconnects = 0
    let reconnectsTotal = 0
    let retriedChunks = 0
    const started = Date.now()
    const report = (force = false, note = ''): void => {
      const now = Date.now()
      if (!force && now - lastReport < 500) return
      lastReport = now
      let bytes = doneBytes
      for (const b of inflight.values()) bytes += b
      const pct = size ? Math.floor((bytes / size) * 100) : 100
      ctx.progress(
        `${summary} · ${formatBytes(bytes)} / ${formatBytes(size)} (${pct}%)${note ? ` · ${note}` : ''}`,
        'running'
      )
    }

    let reconnecting: Promise<Side> | null = null
    /** Sambung ulang sekali untuk semua pekerja; yang lain menunggu hasil yang sama. */
    const reconnect = (broken: Side): Promise<Side> => {
      if (side !== broken) return Promise.resolve(side)
      reconnecting ??= (async () => {
        broken.client.end()
        for (;;) {
          reconnects++
          reconnectsTotal++
          if (reconnects > MAX_RECONNECTS)
            throw new FatalUploadError(
              `Koneksi ke ${host.name} terus putus (${MAX_RECONNECTS} kali percobaan).`
            )
          const wait = Math.min(30_000, 2_000 * reconnects)
          report(
            true,
            `koneksi putus, menyambung ulang ${reconnects}/${MAX_RECONNECTS} dalam ${wait / 1000} detik`
          )
          await sleep(wait, ctx.signal)
          try {
            side = await open(ctx, host)
            return side
          } catch {
            // coba lagi
          }
        }
      })().finally(() => (reconnecting = null))
      return reconnecting
    }

    const sendChunk = async (chunk: Chunk, using: Side): Promise<'ok' | 'bad'> => {
      const expected = await hashRange(local, chunk.start, chunk.length)
      const block = chunk.start / MIB
      const script = [
        `d=${sq(stagePath)}`,
        'mkdir -p "$d" || exit 1',
        `dd of="$d/data" bs=1M seek=${block} conv=notrunc iflag=fullblock status=none || exit 1`,
        `h=$(dd if="$d/data" bs=1M skip=${block} count=${Math.ceil(chunk.length / MIB)} status=none | head -c ${chunk.length} | sha256sum | cut -d" " -f1)`,
        `if [ "$h" = ${expected} ]; then echo ${chunk.index} >> "$d/done"; echo "@@ok"; else echo "@@bad $h"; fi`
      ].join('\n')
      inflight.set(chunk.index, 0)
      try {
        const result = await pushRoot(
          { client: using.client, command: script, password: using.password },
          createReadStream(local, { start: chunk.start, end: chunk.start + chunk.length - 1 }),
          {
            signal: ctx.signal,
            idleMs: IDLE_MS,
            onBytes: (bytes) => {
              inflight.set(chunk.index, bytes)
              report()
            }
          }
        )
        if (result.target.stdout.includes('@@ok')) return 'ok'
        if (result.target.stdout.includes('@@bad')) return 'bad'
        const err = redactSecrets(result.target.stderr.trim().slice(-500))
        if (FATAL.test(err)) throw new FatalUploadError(`Server menolak menulis: ${err}`)
        throw new Error(err || `Potongan ${chunk.index + 1} gagal (kode ${result.target.code}).`)
      } finally {
        inflight.delete(chunk.index)
      }
    }

    const queue = chunks.filter((c) => !done.has(c.index))
    const failures = new Map<number, number>()
    /** Galat fatal di satu pekerja menghentikan pekerja lain sebelum potongan berikutnya. */
    let stopped = false
    const worker = async (): Promise<void> => {
      for (let chunk = queue.shift(); chunk && !stopped; chunk = queue.shift()) {
        for (;;) {
          if (ctx.signal.aborted) throw new Error('Dibatalkan.')
          const using = side
          try {
            const outcome = await sendChunk(chunk, using)
            if (outcome === 'ok') {
              doneBytes += chunk.length
              reconnects = 0
              report()
              break
            }
            // Data rusak di perjalanan: kirim ulang potongan ini saja.
            retriedChunks++
            const count = (failures.get(chunk.index) ?? 0) + 1
            failures.set(chunk.index, count)
            if (count >= CHUNK_RETRIES) {
              stopped = true
              throw new FatalUploadError(
                `Potongan ${chunk.index + 1} terus rusak setelah ${CHUNK_RETRIES} kali dikirim ulang.`
              )
            }
          } catch (error) {
            if (
              ctx.signal.aborted ||
              error instanceof FatalUploadError ||
              error instanceof NoRootError
            ) {
              stopped = true
              throw error
            }
            // Koneksi putus atau macet: sambung ulang, lalu kirim ulang potongan ini.
            await reconnect(using)
          }
        }
      }
    }
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(PARALLEL, Math.max(1, queue.length)) }, worker)
    )
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed) throw failed.reason

    /* ---------- gabungkan dan cek seluruh file ---------- */
    const now = await stat(local)
    if (now.size !== size || now.mtimeMs !== info.mtimeMs)
      throw new FatalUploadError(`${name} berubah di komputer ini selama diunggah. Unggah ulang.`)
    report(true, 'memeriksa SHA-256 seluruh file')
    const sha = await fullHash
    // sha256sum file besar bisa lama: beri waktu sampai satu jam.
    const finish = await runRoot(
      side.client,
      [
        `d=${sq(stagePath)}; f=${sq(finalPath)}`,
        '[ -e "$d/data" ] || : > "$d/data"',
        `if [ "$(stat -c %s "$d/data")" != ${size} ]; then rm -rf "$d"; echo "@@size"; exit 0; fi`,
        'h=$(sha256sum "$d/data" | cut -d" " -f1)',
        `if [ "$h" != ${sha} ]; then rm -rf "$d"; echo "@@sha $h"; exit 0; fi`,
        `chmod ${mode || '0644'} "$d/data"`,
        owner ? `chown ${sq(owner)} "$d/data" || exit 1` : '',
        'mv -f "$d/data" "$f" || exit 1',
        'rm -rf "$d"',
        'echo "@@ok"',
        'ls -la "$f"'
      ]
        .filter(Boolean)
        .join('\n'),
      side.password,
      { timeoutMs: 60 * 60_000, signal: ctx.signal }
    )
    const out = finish.stdout
    if (!out.includes('@@ok')) {
      ctx.progress(summary, 'error')
      if (out.includes('@@size') || out.includes('@@sha'))
        return 'Hasil gabungan di server tidak cocok dengan file asli, jadi dibuang. Unggah ulang (akan mulai dari awal).'
      return `Gagal menyelesaikan unggahan: ${redactSecrets((finish.stderr || out).slice(-800))}`
    }
    ctx.progress(`${summary} · ${formatBytes(size)}`, 'done')
    const seconds = Math.max(1, (Date.now() - started) / 1000)
    return JSON.stringify({
      ok: true,
      path: finalPath,
      size: formatBytes(size),
      sha256: sha,
      verified: 'SHA-256 tiap potongan dan seluruh file cocok',
      chunks: chunks.length,
      resumed_from: resumedBytes ? formatBytes(resumedBytes) : undefined,
      reconnects: reconnectsTotal || undefined,
      resent_chunks: retriedChunks || undefined,
      replaced: existing !== null,
      speed: `${formatBytes((size - resumedBytes) / seconds)}/detik`,
      file: out.split('\n').find((l) => l.startsWith('-'))
    })
  } catch (error) {
    ctx.progress(summary, 'error')
    if (error instanceof NoRootError) throw error
    const message = (error instanceof Error ? error.message : String(error)).replace(/\.+$/, '')
    return `${message === 'Dibatalkan' ? 'Unggahan dibatalkan' : `Unggahan berhenti: ${message}`}. Potongan yang sudah terkirim tersimpan di server; panggil upload_local_file yang sama lagi untuk melanjutkan dari situ.`
  } finally {
    side.client.end()
  }
}
