import { randomUUID } from 'node:crypto'
import { StringDecoder } from 'node:string_decoder'
import type { Client } from 'ssh2'
import { toMessage } from '@shared/errors'
import { FIX_ORDER } from '@shared/host-fix'
import { IpcChannels } from '@shared/ipc'
import type { Host, HostFixJob, SecurityFixId } from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { t } from '../app/locale'
import { FixLog, followScript, launchScript } from '../monitoring/fix-script'
import { describeExecError, execScript } from '../ssh/connect'
import type { HostConnector } from '../ssh/host-connector'
import { SshNetworkError } from '../ssh/issue'
import type { InventoryService } from './inventory.service'

const LAUNCH_TIMEOUT_MS = 60_000
/** Jeda dan batas menunggu perbaikan lain di server itu, misalnya dari komputer lain. */
const BUSY_MS = 5_000
const BUSY_LIMIT_MS = 60 * 60_000
const EMIT_MS = 250
/** Output yang dikirim ke tampilan; sisanya jarang dibaca dan memberatkan. */
const VIEW_OUTPUT = 24_000
/** Jeda sebelum menyambung lagi, total sekitar 10 menit. */
const RETRY_MS = [2_000, 3_000, 5_000, 10_000, ...Array.from({ length: 19 }, () => 30_000)]

interface Deps {
  inventory: Pick<InventoryService, 'sudoPasswordFor'>
  connector: Pick<HostConnector, 'connect' | 'findHost'>
  events: EventBus
  /** Untuk tes. */
  retryMs?: number[]
  busyMs?: number
}

/**
 * Menjalankan perbaikan keamanan di server dan mengikuti kemajuannya. Pekerjaannya sendiri lepas
 * dari koneksi ini (lihat `fix-script.ts`), jadi yang putus cukup disambung dan dibaca ulang.
 */
export class HostFixService {
  private readonly jobs = new Map<string, HostFixJob>()
  private readonly clients = new Map<string, Client>()
  private readonly timers = new Map<string, NodeJS.Timeout>()
  private disposed = false

  constructor(private readonly deps: Deps) {}

  list(): HostFixJob[] {
    return [...this.jobs.values()].map((job) => this.view(job))
  }

  dismiss(hostId: string): void {
    if (this.jobs.get(hostId)?.status !== 'running') this.jobs.delete(hostId)
  }

  async start(hostId: string, ids: SecurityFixId[]): Promise<HostFixJob> {
    const wanted = FIX_ORDER.filter((id) => ids.includes(id))
    if (!wanted.length) throw new Error(t('Pilih minimal satu perbaikan.'))
    const host = await this.host(hostId)
    if (
      wanted.includes('ssh-root') &&
      (host.user || 'root') === 'root' &&
      (host.authMethod ?? 'key') !== 'key'
    )
      throw new Error(
        t(
          'Seasible masuk ke {host} sebagai root dengan password, jadi mematikan login itu akan mengunci diri sendiri. Pasang SSH key dulu di Edit host.',
          { host: host.name }
        )
      )
    return this.run(host, wanted)
  }

  /** Ikuti lagi pekerjaan yang masih berjalan di server. */
  async resume(hostId: string): Promise<HostFixJob> {
    const current = this.jobs.get(hostId)
    if (current?.status === 'running') return this.view(current)
    return this.run(await this.host(hostId), null)
  }

  dispose(): void {
    this.disposed = true
    for (const timer of this.timers.values()) clearTimeout(timer)
    for (const client of this.clients.values()) client.end()
    this.clients.clear()
  }

  private async host(hostId: string): Promise<Host> {
    const host = await this.deps.connector.findHost(hostId)
    if (this.jobs.get(hostId)?.status === 'running')
      throw new Error(t('Perbaikan lain masih berjalan di {host}.', { host: host.name }))
    if (host.becomeMethod === 'su' && host.user !== 'root')
      throw new Error(
        t('{host} memakai su untuk root, jadi perbaikan dijalankan lewat halaman Perintah.', {
          host: host.name
        })
      )
    return host
  }

  private run(host: Host, ids: SecurityFixId[] | null): HostFixJob {
    const job: HostFixJob = {
      hostId: host.id,
      hostName: host.name,
      status: 'running',
      phase: 'starting',
      steps: (ids ?? []).map((id) => ({ id, status: 'waiting', note: '' })),
      output: '',
      message: '',
      startedAt: new Date().toISOString(),
      finishedAt: null
    }
    this.jobs.set(host.id, job)
    this.emit(job, true)
    void this.work(host, job, ids).catch((error) => this.finish(job, 'failed', toMessage(error)))
    return this.view(job)
  }

  private async work(host: Host, job: HostFixJob, ids: SecurityFixId[] | null): Promise<void> {
    const id = ids ? randomUUID() : null
    let started = !ids
    if (ids && id) {
      const answer = await this.launch(host, job, ids, id)
      if (this.disposed) return
      if (answer === 'noroot') return this.noRoot(host, job)
      started = answer === 'started'
    }
    const neverStarted = (): void =>
      this.finish(
        job,
        'failed',
        t('Koneksi ke {host} putus sebelum perbaikan dimulai. Coba lagi.', { host: host.name })
      )

    const delays = this.deps.retryMs ?? RETRY_MS
    let attempt = 0
    for (;;) {
      const log = new FixLog()
      try {
        await this.follow(host, job, log, id)
      } catch {
        // Koneksi gagal dibuka: dicoba lagi di bawah.
      }
      if (this.disposed) return
      if (log.end === 'noroot') return this.noRoot(host, job)
      if (id && log.job !== null && log.job !== id) return neverStarted()
      if (log.end === 'none' && !started) return neverStarted()
      if (log.end === 'gone' || log.end === 'none')
        return this.finish(
          job,
          'failed',
          t('Perbaikan berhenti di tengah jalan: server restart atau prosesnya dihentikan.')
        )
      if (log.end) {
        const reboot = log.end === 'success' && job.steps.some((s) => s.id === 'reboot')
        job.rebooting = reboot && !log.restarted
        return this.finish(
          job,
          log.end,
          !reboot
            ? ''
            : log.restarted
              ? t('Server sudah selesai restart.')
              : t('Server sedang restart. Biasanya kembali online dalam 1-2 menit.')
        )
      }

      // Sempat tersambung berarti jaringannya kembali; hitungan percobaan mulai dari awal.
      if (log.steps.length) {
        attempt = 0
        started = true
      }
      if (attempt >= delays.length) {
        job.detached = true
        return this.finish(
          job,
          'failed',
          t(
            'Koneksi ke {host} putus dan belum bisa disambung lagi. Perbaikannya tetap berjalan di server; buka lagi tab Keamanan nanti untuk melihat hasilnya.',
            { host: host.name }
          )
        )
      }
      job.phase = 'reconnecting'
      this.emit(job, true)
      await new Promise((resolve) => setTimeout(resolve, delays[attempt++]))
      if (this.disposed) return
    }
  }

  /** Lepas pekerjaannya. `unknown`: koneksi putus sebelum server sempat menjawab. */
  private async launch(
    host: Host,
    job: HostFixJob,
    ids: SecurityFixId[],
    id: string
  ): Promise<'started' | 'noroot' | 'unknown'> {
    const giveUp = Date.now() + BUSY_LIMIT_MS
    for (;;) {
      const { client, password } = await this.connect(host)
      const script = launchScript(id, ids, host.port || 22, password)
      const answer = await execScript(client, script, LAUNCH_TIMEOUT_MS).catch((error) => {
        if (error instanceof SshNetworkError) return ''
        throw error
      })
      if (this.disposed) return 'unknown'
      if (/^@@noroot/m.test(answer)) return 'noroot'
      if (/^@@started/m.test(answer)) return 'started'
      if (!/^@@exit/m.test(answer)) return 'unknown'
      if (!/^@@busy/m.test(answer)) {
        const detail = answer.replace(/^@@.*$/gm, '').trim()
        throw new Error(
          t('Perbaikan tidak bisa dimulai di {host}. {detail}', { host: host.name, detail })
        )
      }
      // Perbaikan lain masih berjalan di server: tunggu, jangan sampai yang ini hilang.
      if (Date.now() > giveUp)
        throw new Error(t('Perbaikan lain masih berjalan di {host}.', { host: host.name }))
      if (job.phase !== 'waiting') {
        job.phase = 'waiting'
        this.emit(job, true)
      }
      await new Promise((resolve) => setTimeout(resolve, this.deps.busyMs ?? BUSY_MS))
      if (this.disposed) return 'unknown'
    }
  }

  private noRoot(host: Host, job: HostFixJob): void {
    job.needsRoot = true
    this.finish(
      job,
      'failed',
      host.hasSudoPassword
        ? t('Tidak bisa menjadi root di {host}. Password sudo yang tersimpan mungkin salah.', {
            host: host.name
          })
        : t('Perbaikan butuh akses root di {host}. Isi password sudo-nya dulu.', {
            host: host.name
          })
    )
  }

  private async connect(host: Host): Promise<{ client: Client; password: string | null }> {
    // Password dulu: bila gagal dibaca, jangan sampai ada koneksi terbuka tanpa pemilik.
    const password = await this.deps.inventory.sudoPasswordFor(host.id)
    const current = this.clients.get(host.id)
    if (current) return { client: current, password }
    const client = await this.deps.connector.connect(host)
    if (this.disposed) {
      client.end()
      throw new Error('disposed')
    }
    this.clients.set(host.id, client)
    client.on('close', () => {
      if (this.clients.get(host.id) === client) this.clients.delete(host.id)
    })
    return { client, password }
  }

  /** Baca log dari awal sampai pekerjaan selesai atau koneksi putus. */
  private async follow(host: Host, job: HostFixJob, log: FixLog, id: string | null): Promise<void> {
    const { client, password } = await this.connect(host)
    await new Promise<void>((resolve, reject) => {
      client.exec('sh -s', (error, stream) => {
        if (error) return reject(describeExecError(error))
        const decoder = new StringDecoder('utf8')
        stream.on('data', (data: Buffer) => {
          log.feed(decoder.write(data))
          // Log milik perbaikan lain: yang ini ternyata tidak sempat dimulai.
          if (id && log.job !== null && log.job !== id) return void stream.close()
          if (log.ageSeconds !== null)
            job.startedAt = new Date(Date.now() - log.ageSeconds * 1000).toISOString()
          log.ageSeconds = null
          // Sebelum rencananya terbaca, tampilan tetap memakai kemajuan terakhir.
          if (!log.steps.length) return
          job.phase = log.waiting ? 'waiting' : 'working'
          job.steps = log.steps
          job.output = log.output
          this.emit(job)
        })
        stream.stderr.on('data', () => undefined)
        stream.on('close', () => resolve())
        stream.on('error', () => undefined)
        stream.end(followScript(password))
      })
    })
  }

  private finish(job: HostFixJob, status: 'success' | 'failed', message: string): void {
    if (this.disposed) return
    job.status = status
    job.message = message
    job.finishedAt = new Date().toISOString()
    this.clients.get(job.hostId)?.end()
    this.clients.delete(job.hostId)
    this.emit(job, true)
  }

  private view(job: HostFixJob): HostFixJob {
    return { ...structuredClone(job), output: job.output.slice(-VIEW_OUTPUT) }
  }

  private emit(job: HostFixJob, now = false): void {
    const timer = this.timers.get(job.hostId)
    if (timer && !now) return
    clearTimeout(timer)
    this.timers.delete(job.hostId)
    if (now) this.deps.events.emit(IpcChannels.monitoring.fix, this.view(job))
    else
      this.timers.set(
        job.hostId,
        setTimeout(() => {
          this.timers.delete(job.hostId)
          this.deps.events.emit(IpcChannels.monitoring.fix, this.view(job))
        }, EMIT_MS)
      )
  }
}
