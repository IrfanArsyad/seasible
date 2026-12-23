import { StringDecoder } from 'node:string_decoder'
import type { Readable, Writable } from 'node:stream'
import type { Client, ClientChannel } from 'ssh2'
import { t } from '../app/locale'
import { describeExecError } from '../ssh/connect'

/** Kutip satu argumen untuk shell POSIX. */
export const sq = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/** Galat bila tidak ada akses root (bukan root, sudo tidak bisa, atau password sudo salah). */
export class NoRootError extends Error {}

const NO_ROOT_CODE = 90
const TAIL = 4000

/**
 * Bungkus perintah supaya berjalan sebagai root. Baris pertama stdin adalah password sudo
 * (boleh kosong); sisa stdin diteruskan ke perintah. Password tidak pernah muncul di argumen
 * proses. `sudo -v` menyimpan kredensial untuk proses ini, lalu perintah dijalankan dengan
 * `sudo -n`; bila cache sudo dimatikan, password diberikan ulang lewat stdin (sudo membaca
 * password per byte, jadi data setelahnya utuh).
 */
export function rootShell(command: string, asRoot = true): string {
  const body = `export LC_ALL=C DEBIAN_FRONTEND=noninteractive
${command}`
  // Tanpa root: protokol stdin sama (baris pertama password, dibuang), perintah jalan sebagai
  // user login. Dipakai bila host tidak punya akses root, misalnya untuk menjelajah file.
  if (!asRoot) return `sh -c ${sq(`IFS= read -r PW; unset PW; sh -c ${sq(body)}`)}`
  const script = [
    'IFS= read -r PW',
    'if [ "$(id -u)" = 0 ]; then MODE=root',
    'elif sudo -n true 2>/dev/null; then MODE=nopw',
    `elif [ -n "$PW" ] && printf '%s\\n' "$PW" | sudo -S -p '' -v 2>/dev/null; then`,
    '  if sudo -n true 2>/dev/null; then MODE=nopw; else MODE=pw; fi',
    `else echo '@@noroot' >&2; exit ${NO_ROOT_CODE}; fi`,
    `case $MODE in`,
    `  root) unset PW; sh -c ${sq(body)} ;;`,
    `  nopw) unset PW; sudo -n sh -c ${sq(body)} ;;`,
    `  pw) { printf '%s\\n' "$PW"; unset PW; cat; } | sudo -S -p '' sh -c ${sq(body)} ;;`,
    'esac'
  ].join('\n')
  return `sh -c ${sq(script)}`
}

export interface RootResult {
  code: number
  stdout: string
  stderr: string
}

export interface RootOptions {
  /** Data untuk stdin perintah (setelah baris password). */
  input?: string
  timeoutMs?: number
  signal?: AbortSignal
  /** Dipanggil untuk setiap potongan stdout/stderr, misalnya untuk log langkah. */
  onOutput?: (text: string) => void
  /** Simpan stdout utuh (untuk hasil pemindaian). Bawaan: hanya bagian akhir. */
  fullStdout?: boolean
  /** false: jalankan sebagai user login, bukan root. Bawaan: root. */
  asRoot?: boolean
}

function openExec(client: Client, command: string): Promise<ClientChannel> {
  return new Promise((resolve, reject) => {
    client.exec(command, (error, stream) => {
      if (error) reject(describeExecError(error))
      else resolve(stream)
    })
  })
}

/**
 * Buka channel sambil mengawasi stream file lokal: file yang gagal dibuka sebelum channel siap
 * dilaporkan sebagai galat biasa, dan stream ditutup bila channel gagal dibuka.
 */
async function openWith(
  client: Client,
  command: string,
  file: Readable | Writable
): Promise<ClientChannel> {
  let early: Error | null = null
  file.on('error', (error: Error) => (early ??= error))
  try {
    const stream = await openExec(client, command)
    if (!early) return stream
    stream.close()
  } catch (error) {
    file.destroy()
    throw error
  }
  throw early
}

const tail = (text: string): string => (text.length > TAIL ? text.slice(-TAIL) : text)

function check(result: RootResult): RootResult {
  // Penanda hanya ditulis pembungkus root. Kode keluar tidak selalu sampai (beberapa server SSH
  // menutup channel tanpa exit-status), jadi penanda saja sudah cukup selama kodenya bukan 0.
  if (result.stderr.includes('@@noroot') && result.code !== 0)
    throw new NoRootError(
      t(
        'Butuh akses root. Login sebagai root, atur sudo tanpa password, atau simpan password sudo di Edit host.'
      )
    )
  return result
}

/** Jalankan perintah sebagai root dan tunggu selesai. */
export async function runRoot(
  client: Client,
  command: string,
  password: string | null,
  options: RootOptions = {}
): Promise<RootResult> {
  const stream = await openExec(client, rootShell(command, options.asRoot ?? true))
  return check(
    await new Promise<RootResult>((resolve, reject) => {
      const out = new StringDecoder('utf8')
      const err = new StringDecoder('utf8')
      let stdout = ''
      let stderr = ''
      let code = -1
      let timer: NodeJS.Timeout | undefined

      const abort = (): void => {
        stream.close()
        reject(new Error(t('Dibatalkan.')))
      }
      if (options.signal?.aborted) return abort()
      options.signal?.addEventListener('abort', abort, { once: true })
      if (options.timeoutMs) {
        timer = setTimeout(() => {
          stream.close()
          reject(new Error(t('Waktu habis menunggu server.')))
        }, options.timeoutMs)
      }

      stream.on('data', (chunk: Buffer) => {
        const text = out.write(chunk)
        stdout = options.fullStdout ? stdout + text : tail(stdout + text)
        options.onOutput?.(text)
      })
      stream.stderr.on('data', (chunk: Buffer) => {
        const text = err.write(chunk)
        stderr = tail(stderr + text)
        options.onOutput?.(text)
      })
      stream.on('exit', (exitCode: number | null) => {
        code = exitCode ?? -1
      })
      stream.on('close', () => {
        if (timer) clearTimeout(timer)
        options.signal?.removeEventListener('abort', abort)
        resolve({ code, stdout: stdout + out.end(), stderr: stderr + err.end() })
      })
      stream.write(`${password ?? ''}\n`)
      stream.end(options.input ?? '')
    })
  )
}

export interface PipeResult {
  bytes: number
  source: RootResult
  target: RootResult
}

/**
 * Alirkan stdout perintah di server sumber ke stdin perintah di server tujuan, lewat komputer
 * ini. Kedua server tidak perlu saling terhubung. Tekanan balik dihormati supaya memori tetap
 * kecil walau datanya puluhan GB.
 */
export async function pipeRoot(
  from: { client: Client; command: string; password: string | null },
  to: { client: Client; command: string; password: string | null },
  options: { signal?: AbortSignal; onBytes?: (bytes: number) => void } = {}
): Promise<PipeResult> {
  const target = await openExec(to.client, rootShell(to.command))
  let source: ClientChannel
  try {
    source = await openExec(from.client, rootShell(from.command))
  } catch (error) {
    target.close()
    throw error
  }

  const result = await new Promise<PipeResult>((resolve, reject) => {
    let bytes = 0
    const res = {
      source: { code: -1, stdout: '', stderr: '' },
      target: { code: -1, stdout: '', stderr: '' }
    }
    let closed = 0
    const done = (): void => {
      closed += 1
      if (closed === 2) {
        options.signal?.removeEventListener('abort', abort)
        resolve({ bytes, ...res })
      }
    }
    const abort = (): void => {
      source.close()
      target.close()
      reject(new Error(t('Dibatalkan.')))
    }
    if (options.signal?.aborted) return abort()
    options.signal?.addEventListener('abort', abort, { once: true })

    let lastReport = 0
    source.on('data', (chunk: Buffer) => {
      bytes += chunk.length
      if (!target.write(chunk)) source.pause()
      const now = Date.now()
      if (now - lastReport > 500) {
        lastReport = now
        options.onBytes?.(bytes)
      }
    })
    target.on('drain', () => source.resume())
    source.stderr.on('data', (chunk: Buffer) => {
      res.source.stderr = tail(res.source.stderr + chunk.toString('utf8'))
    })
    target.stderr.on('data', (chunk: Buffer) => {
      res.target.stderr = tail(res.target.stderr + chunk.toString('utf8'))
    })
    target.on('data', (chunk: Buffer) => {
      res.target.stdout = tail(res.target.stdout + chunk.toString('utf8'))
    })
    source.on('exit', (code: number | null) => (res.source.code = code ?? -1))
    target.on('exit', (code: number | null) => (res.target.code = code ?? -1))
    source.on('close', () => {
      options.onBytes?.(bytes)
      target.end()
      done()
    })
    target.on('close', () => {
      // Tujuan berhenti lebih dulu (misalnya disk penuh): hentikan sumber juga.
      if (closed === 0) source.close()
      done()
    })

    target.write(`${to.password ?? ''}\n`)
    source.write(`${from.password ?? ''}\n`)
    source.end()
  })

  check(result.source)
  check(result.target)
  return result
}

/** Koneksi masih terbuka tetapi data berhenti bergerak terlalu lama. */
export class StalledError extends Error {}

/**
 * Alirkan data dari komputer ini (misalnya file lokal) ke stdin perintah root di server.
 * Tekanan balik dihormati, jadi file puluhan GB tidak memenuhi memori.
 */
export async function pushRoot(
  to: { client: Client; command: string; password: string | null; asRoot?: boolean },
  input: Readable,
  options: {
    signal?: AbortSignal
    onBytes?: (bytes: number) => void
    /** Anggap koneksi macet bila tidak ada data bergerak selama ini (ms). */
    idleMs?: number
  } = {}
): Promise<{ bytes: number; target: RootResult }> {
  const target = await openWith(to.client, rootShell(to.command, to.asRoot ?? true), input)
  const result = await new Promise<{ bytes: number; target: RootResult }>((resolve, reject) => {
    let bytes = 0
    let lastReport = 0
    let failed = false
    let idle: NodeJS.Timeout | undefined
    const res: RootResult = { code: -1, stdout: '', stderr: '' }
    const fail = (error: Error): void => {
      if (failed) return
      failed = true
      if (idle) clearTimeout(idle)
      input.destroy()
      target.close()
      reject(error)
    }
    const abort = (): void => fail(new Error(t('Dibatalkan.')))
    if (options.signal?.aborted) return abort()
    options.signal?.addEventListener('abort', abort, { once: true })

    const alive = (): void => {
      if (!options.idleMs) return
      if (idle) clearTimeout(idle)
      idle = setTimeout(
        () => fail(new StalledError(t('Koneksi macet: tidak ada data bergerak.'))),
        options.idleMs
      )
    }
    alive()

    target.stderr.on('data', (chunk: Buffer) => {
      alive()
      res.stderr = tail(res.stderr + chunk.toString('utf8'))
    })
    target.on('data', (chunk: Buffer) => {
      alive()
      res.stdout = tail(res.stdout + chunk.toString('utf8'))
    })
    target.on('exit', (code: number | null) => (res.code = code ?? -1))
    target.on('drain', () => {
      alive()
      input.resume()
    })
    target.on('close', () => {
      if (idle) clearTimeout(idle)
      options.signal?.removeEventListener('abort', abort)
      input.destroy()
      if (!failed) resolve({ bytes, target: res })
    })

    target.write(`${to.password ?? ''}\n`)
    input.on('data', (chunk: Buffer | string) => {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      bytes += buffer.length
      alive()
      if (!target.write(buffer)) input.pause()
      const now = Date.now()
      if (now - lastReport > 500) {
        lastReport = now
        options.onBytes?.(bytes)
      }
    })
    input.on('end', () => {
      options.onBytes?.(bytes)
      target.end()
    })
    input.on('error', (error) => fail(error))
  })
  return { bytes: result.bytes, target: check(result.target) }
}

/**
 * Kebalikan `pushRoot`: alirkan stdout perintah di server ke `output` (misalnya file lokal),
 * dengan tekanan balik dan deteksi koneksi macet. stderr disimpan (bagian akhir) untuk
 * pesan galat dan penanda seperti checksum.
 */
export async function pullRoot(
  from: { client: Client; command: string; password: string | null; asRoot?: boolean },
  output: Writable,
  options: {
    signal?: AbortSignal
    onBytes?: (bytes: number) => void
    /** Anggap koneksi macet bila tidak ada data bergerak selama ini (ms). */
    idleMs?: number
  } = {}
): Promise<{ bytes: number; source: RootResult }> {
  const source = await openWith(from.client, rootShell(from.command, from.asRoot ?? true), output)
  const result = await new Promise<{ bytes: number; source: RootResult }>((resolve, reject) => {
    let bytes = 0
    let lastReport = 0
    let settled = false
    let idle: NodeJS.Timeout | undefined
    const res: RootResult = { code: -1, stdout: '', stderr: '' }
    const fail = (error: Error): void => {
      if (settled) return
      settled = true
      if (idle) clearTimeout(idle)
      source.close()
      output.destroy()
      reject(error)
    }
    const abort = (): void => fail(new Error(t('Dibatalkan.')))
    if (options.signal?.aborted) return abort()
    options.signal?.addEventListener('abort', abort, { once: true })

    const alive = (): void => {
      if (!options.idleMs) return
      if (idle) clearTimeout(idle)
      idle = setTimeout(
        () => fail(new StalledError(t('Koneksi macet: tidak ada data bergerak.'))),
        options.idleMs
      )
    }
    alive()

    source.stderr.on('data', (chunk: Buffer) => {
      alive()
      res.stderr = tail(res.stderr + chunk.toString('utf8'))
    })
    source.on('data', (chunk: Buffer) => {
      alive()
      bytes += chunk.length
      if (!output.write(chunk)) source.pause()
      const now = Date.now()
      if (now - lastReport > 500) {
        lastReport = now
        options.onBytes?.(bytes)
      }
    })
    output.on('drain', () => {
      alive()
      source.resume()
    })
    output.on('error', (error) => fail(error))
    source.on('exit', (code: number | null) => (res.code = code ?? -1))
    source.on('close', () => {
      if (idle) clearTimeout(idle)
      options.signal?.removeEventListener('abort', abort)
      if (settled) return
      // Selesai setelah semua data benar-benar tertulis ke disk.
      output.end(() => {
        if (settled) return
        settled = true
        options.onBytes?.(bytes)
        resolve({ bytes, source: res })
      })
    })
    source.write(`${from.password ?? ''}\n`)
    source.end()
  })
  return { bytes: result.bytes, source: check(result.source) }
}
