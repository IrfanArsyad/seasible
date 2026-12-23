import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { posix } from 'node:path'
import { NoRootError, pushRoot, runRoot, sq } from '../clone/remote'
import { redactSecrets } from '../ai/diagnostics'
import { t } from '../app/locale'
import {
  CHUNK_SIZE,
  FATAL,
  FatalTransferError,
  hashRange,
  IDLE_MS,
  MIB,
  parseDone,
  planChunks,
  Reconnector,
  runChunks,
  type Session,
  type TransferProgress
} from './chunks'
import { copyMode, copyOwner } from './remote-fs'

/**
 * Unggah satu file dari komputer ini ke server ala torrent: potongan 8 MB dikirim beberapa
 * sekaligus dan SHA-256-nya dicek di server. Potongan yang sudah benar dicatat di folder staging
 * di server, jadi saat koneksi putus aplikasi menyambung ulang sendiri dan hanya mengirim
 * potongan yang belum ada; unggahan yang dibatalkan bisa dilanjutkan nanti. File tujuan baru
 * muncul setelah SHA-256 seluruh file cocok.
 */

/** Tujuan sudah ada saat file akan dipasang; potongannya disimpan, jadi bisa dilanjutkan. */
export class TargetExistsError extends FatalTransferError {}

export interface UploadPlan {
  /** Path akhir di server (nama file ditambahkan bila tujuannya folder). */
  finalPath: string
  /** Tujuan berupa folder: tidak bisa ditimpa file. */
  isDir: boolean
  /** Ukuran file lama di tujuan, atau null bila belum ada. */
  existing: number | null
  /** Ruang kosong di disk tujuan (byte, 0 bila tidak diketahui). */
  freeBytes: number
  stagePath: string
  /** Potongan yang sudah ada dari unggahan sebelumnya. */
  done: Set<number>
  resumedBytes: number
}

export interface UploadResult {
  sha256: string
  reconnects: number
  resent: number
  /** Baris `ls -la` file hasil. */
  listing?: string
  seconds: number
}

const run = (
  session: Session,
  command: string,
  signal: AbortSignal,
  options: { timeoutMs?: number; fullStdout?: boolean } = {}
): ReturnType<typeof runRoot> =>
  runRoot(session.client, command, session.password, {
    timeoutMs: 180_000,
    ...options,
    signal,
    asRoot: session.asRoot
  })

/** Baca tujuan di server: path akhir, file lama, ruang disk, dan potongan yang sudah ada. */
export async function probeUpload(
  session: Session,
  input: {
    name: string
    remote: string
    /** Tujuan pasti folder (diakhiri `/`). */
    wantsDir: boolean
    size: number
    stage: string
    signal: AbortSignal
  }
): Promise<UploadPlan> {
  const chunks = planChunks(input.size)
  const probe = await run(
    session,
    [
      `T=${sq(input.remote)}`,
      input.wantsDir ? 'D=1' : '[ -d "$T" ] && D=1 || D=0',
      `if [ "$D" = 1 ]; then F="\${T%/}/"${sq(input.name)}; else F="$T"; fi`,
      // Path tidak dibaca balik dari server: echo milik dash mengubah \n dan \c di dalam nama.
      'echo "$D"',
      'if [ -d "$F" ]; then echo dir; elif [ -e "$F" ]; then echo "file $(stat -c %s "$F")"; else echo none; fi',
      'p=$(dirname "$F"); while [ ! -e "$p" ]; do p=$(dirname "$p"); done',
      `df -Pk "$p" | awk 'NR==2{print $4}'`,
      `S="\${F%/*}/"${sq(input.stage)}`,
      `if [ "$(cat "$S/meta" 2>/dev/null)" = ${sq(`${input.size} ${CHUNK_SIZE}`)} ]; then cat "$S/done" 2>/dev/null; fi`
    ].join('\n'),
    input.signal,
    // Utuh: daftar potongan file besar melebihi batas ekor stdout bawaan.
    { fullStdout: true }
  )
  const [toDir = '', state = 'none', freeRaw = '0', ...rest] = probe.stdout.trim().split('\n')
  if (!/^[01]$/.test(toDir)) throw new Error(t('Gagal membaca tujuan di server.'))
  const finalPath = toDir === '1' ? posix.join(input.remote, input.name) : input.remote
  const stagePath = posix.join(posix.dirname(finalPath), input.stage)
  const done = parseDone(rest.join('\n'), chunks.length)
  return {
    finalPath,
    isDir: state === 'dir',
    existing: state.startsWith('file') ? Number(state.split(' ')[1] ?? 0) : null,
    freeBytes: (Number(freeRaw) || 0) * 1024,
    stagePath,
    done,
    resumedBytes: chunks.filter((c) => done.has(c.index)).reduce((n, c) => n + c.length, 0)
  }
}

/**
 * Kirim file sesuai rencana `probeUpload`, cek SHA-256 seluruh file, lalu pindahkan ke tujuan.
 * `finish.inherit`: file baru mengikuti mode/pemilik file lama, atau pemilik folder tujuan.
 */
export async function sendFile(
  first: Session,
  plan: UploadPlan,
  job: {
    local: string
    size: number
    mtimeMs: number
    hostName: string
    signal: AbortSignal
    open: () => Promise<Session>
    onProgress: (progress: TransferProgress) => void
    /** `overwrite` false: berhenti bila tujuan muncul selama file dikirim. */
    finish?: { mode?: string; owner?: string; inherit?: boolean; overwrite?: boolean }
  }
): Promise<UploadResult> {
  const { local, size, signal } = job
  const chunks = planChunks(size)
  const started = Date.now()
  const fullHash = hashRange(local)
  fullHash.catch(() => undefined)

  await run(
    first,
    // Folder staging tertutup untuk user lain sampai izin akhirnya dipasang.
    `mkdir -p ${sq(plan.stagePath)} && chmod 700 ${sq(plan.stagePath)} && echo ${sq(`${size} ${CHUNK_SIZE}`)} > ${sq(`${plan.stagePath}/meta`)}`,
    signal
  )

  const inflight = new Map<number, number>()
  let doneBytes = plan.resumedBytes
  let lastReport = 0
  const report = (force = false, note?: string): void => {
    const now = Date.now()
    if (!force && now - lastReport < 250) return
    lastReport = now
    let bytes = doneBytes
    for (const b of inflight.values()) bytes += b
    job.onProgress({ bytes: Math.min(bytes, size), phase: 'sending', note })
  }
  const reconnector = new Reconnector(first, {
    open: job.open,
    signal,
    hostName: job.hostName,
    onWait: (note) => report(true, note)
  })

  const stagePath = plan.stagePath
  try {
    return await sendAndFinish()
  } finally {
    // Koneksi terakhir (bisa hasil sambung ulang) ditutup di sini.
    reconnector.session.client.end()
  }

  async function sendAndFinish(): Promise<UploadResult> {
    const { resent } = await runChunks(
      chunks.filter((c) => !plan.done.has(c.index)),
      reconnector,
      {
        signal,
        isFatal: (error) => error instanceof NoRootError,
        onDone: (chunk) => {
          doneBytes += chunk.length
          report()
        },
        work: async (chunk, using) => {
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
              {
                client: using.client,
                command: script,
                password: using.password,
                asRoot: using.asRoot
              },
              createReadStream(local, { start: chunk.start, end: chunk.start + chunk.length - 1 }),
              {
                signal,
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
            if (FATAL.test(err))
              throw new FatalTransferError(t('Server menolak menulis: {error}', { error: err }))
            throw new Error(
              err ||
                t('Potongan {n} gagal (kode {code}).', {
                  n: chunk.index + 1,
                  code: result.target.code
                })
            )
          } finally {
            inflight.delete(chunk.index)
          }
        }
      }
    )

    /* ---------- gabungkan dan cek seluruh file ---------- */
    const now = await stat(local)
    if (now.size !== size || now.mtimeMs !== job.mtimeMs)
      throw new FatalTransferError(
        t('{name} berubah di komputer ini selama diunggah. Unggah ulang.', { name: local })
      )
    job.onProgress({ bytes: size, phase: 'verifying' })
    const sha = await fullHash
    const finish = job.finish ?? {}
    const root = reconnector.session.asRoot
    const attributes = finish.inherit
      ? [
          'if [ -e "$f" ]; then',
          `  ${copyOwner('"$f"', '"$d/data"')}`,
          `  ${copyMode('"$f"', '"$d/data"')}`,
          'else',
          `  chmod ${finish.mode || '0644'} "$d/data"`,
          root ? `  ${copyOwner('"$(dirname "$f")"', '"$d/data"')}` : '  :',
          'fi'
        ]
      : [
          `chmod ${finish.mode || '0644'} "$d/data"`,
          finish.owner ? `chown ${sq(finish.owner)} "$d/data" || exit 1` : ''
        ]
    // sha256sum file besar bisa lama: beri waktu sampai satu jam.
    const result = await run(
      reconnector.session,
      [
        `d=${sq(stagePath)}; f=${sq(plan.finalPath)}`,
        // Menimpa symlink: yang diganti file aslinya, linknya tetap ada.
        finish.inherit ? 'if [ -L "$f" ] && [ -e "$f" ]; then f=$(readlink -f -- "$f"); fi' : '',
        '[ -e "$d/data" ] || : > "$d/data"',
        `if [ "$(stat -c %s "$d/data")" != ${size} ]; then rm -rf "$d"; echo "@@size"; exit 0; fi`,
        // Sekali lagi bila berbeda: gangguan baca sesaat tidak boleh membuang seluruh kiriman.
        `for i in 1 2; do h=$(sha256sum "$d/data" | cut -d" " -f1); [ "$h" = ${sha} ] && break; done`,
        '[ ${#h} = 64 ] || { echo "sha256sum" >&2; exit 1; }',
        `if [ "$h" != ${sha} ]; then rm -rf "$d"; echo "@@sha $h"; exit 0; fi`,
        // Tujuan bisa muncul selama pengiriman; mv ke folder juga akan masuk ke dalamnya.
        finish.overwrite === false
          ? 'if [ -e "$f" ] || [ -L "$f" ]; then echo "@@exists"; exit 0; fi'
          : 'if [ -d "$f" ]; then echo "@@exists"; exit 0; fi',
        ...attributes,
        // Tanpa root pemilik file lama tidak bisa dipasang: isi file lamanya yang diganti.
        finish.overwrite === false
          ? // -n: file yang muncul tepat sebelum baris ini pun tidak tertimpa.
            'mv -n -- "$d/data" "$f"; if [ -e "$d/data" ]; then if [ -e "$f" ] || [ -L "$f" ]; then echo "@@exists"; exit 0; fi; exit 1; fi'
          : finish.inherit
            ? 'if [ -f "$f" ] && [ -w "$f" ] && [ "$(stat -c %u:%g -- "$f")" != "$(stat -c %u:%g -- "$d/data")" ]; then cat "$d/data" > "$f" || exit 1; else mv -f "$d/data" "$f" || exit 1; fi'
            : 'mv -f "$d/data" "$f" || exit 1',
        'rm -rf "$d"',
        'echo "@@ok"',
        'ls -la "$f"'
      ]
        .filter(Boolean)
        .join('\n'),
      signal,
      { timeoutMs: 60 * 60_000 }
    )
    const out = result.stdout
    if (!out.includes('@@ok')) {
      if (out.includes('@@exists'))
        throw new TargetExistsError(
          t('{name} sudah ada di {dir}. Pilih Timpa untuk menggantinya.', {
            name: posix.basename(plan.finalPath),
            dir: posix.dirname(plan.finalPath)
          })
        )
      if (out.includes('@@size') || out.includes('@@sha'))
        throw new FatalTransferError(
          t(
            'Hasil gabungan di server tidak cocok dengan file asli, jadi dibuang. Unggah ulang (akan mulai dari awal).'
          )
        )
      throw new FatalTransferError(
        t('Gagal menyelesaikan unggahan: {error}', {
          error: redactSecrets((result.stderr || out).slice(-800)) || t('koneksi terputus')
        })
      )
    }
    return {
      sha256: sha,
      reconnects: reconnector.total,
      resent,
      listing: out.split('\n').find((l) => l.startsWith('-')),
      seconds: Math.max(1, (Date.now() - started) / 1000)
    }
  }
}
