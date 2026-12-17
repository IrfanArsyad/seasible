import { randomUUID } from 'node:crypto'
import type { Client } from 'ssh2'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type {
  CloneJob,
  CloneRequest,
  CloneScan,
  CloneStep,
  CloneStepStatus,
  CloneTarget,
  Host
} from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { NoRootError, pipeRoot, runRoot, type RootResult } from '../clone/remote'
import {
  parseScan,
  parseTarget,
  SCAN_SCRIPT,
  sections,
  TARGET_SCRIPT,
  type ScanDetails
} from '../clone/scan'
import {
  composeUpScript,
  CONFIG_EXCLUDES,
  configPaths,
  DOCKER_INSTALL,
  firewallScript,
  HOME_EXCLUDES,
  MYSQL_PREPARE,
  MYSQL_SOURCE,
  MYSQL_TARGET,
  packagesScript,
  PG_PREPARE,
  PG_SOURCE,
  PG_TARGET,
  pm2Script,
  REPO_PATHS,
  SERVICE_EXCLUDES,
  SERVICE_PATHS,
  servicesScript,
  snapsScript,
  systemScript,
  tarSource,
  tarTarget,
  USERS_SOURCE,
  usersTarget,
  VERIFY_SCRIPT,
  volumeLabelsSource,
  volumesCreateTarget,
  volumesSource,
  volumesTarget
} from '../clone/steps'
import type { HostConnector } from '../ssh/host-connector'
import type { InventoryService } from './inventory.service'

interface CloneDeps {
  inventory: InventoryService
  connector: HostConnector
  events: EventBus
}

interface Side {
  host: Host
  client: Client
  password: string | null
}

interface StepContext {
  source: Side
  target: Side
  details: ScanDetails
  scan: CloneScan
  targetInfo: CloneTarget
  selected: Set<string>
  request: CloneRequest
  signal: AbortSignal
  step: CloneStep
  log: (text: string) => void
}

interface WhenContext {
  selected: Set<string>
  details: ScanDetails
}

interface StepDef {
  id: string
  label: string
  /** Langkah berjalan bila fungsi ini benar. */
  when: (ctx: WhenContext) => boolean
  run: (ctx: StepContext) => Promise<CloneStepStatus | void>
}

const SCAN_TIMEOUT = 300_000
const LONG = 3 * 60 * 60_000
const LOG_MAX = 6000
const EMIT_MS = 400

const formatBytes = (bytes: number): string =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`

const hidden = (text: string): string =>
  text
    .split('\n')
    .filter((l) => !/^@@(tar|untar|code) /.test(l))
    .join('\n')

/** Langkah selesai dengan peringatan bila output memuat penanda skip/fail. */
const outcome = (text: string): CloneStepStatus =>
  /^@@(skip|fail|missing)\b/m.test(text) ? 'warning' : 'done'

/** Kode keluar tar: 0 sukses, 1 ada file berubah saat dibaca (wajar), selebihnya gagal. */
function tarStatus(result: { source: RootResult; target: RootResult }): CloneStepStatus {
  const tar = Number(/@@tar (\d+)/.exec(result.source.stderr)?.[1] ?? -1)
  const untar = Number(/@@untar (\d+)/.exec(result.target.stderr)?.[1] ?? -1)
  if (tar > 1 || untar > 1 || tar < 0 || untar < 0) {
    const reason = /No space left on device/i.test(result.target.stderr)
      ? 'Disk server baru penuh.'
      : 'Penyalinan gagal.'
    throw new Error(`${reason}\n${tailLines(result.target.stderr + '\n' + result.source.stderr)}`)
  }
  return tar === 1 || untar === 1 ? 'warning' : 'done'
}

const tailLines = (text: string, lines = 12): string =>
  hidden(text).trim().split('\n').slice(-lines).join('\n')

/**
 * Clone server: membaca server lama dan menyalin paket, user, konfigurasi, data aplikasi,
 * database, dan Docker ke server baru. Data dialirkan lewat komputer ini, jadi kedua server
 * tidak perlu saling terhubung. Server lama hanya dibaca (kecuali container Docker yang
 * dihentikan sebentar bila diminta).
 */
export class CloneService {
  private readonly details = new Map<string, ScanDetails>()
  private readonly scans = new Map<string, CloneScan>()
  private job: CloneJob | null = null
  private controller: AbortController | null = null
  private emitTimer: NodeJS.Timeout | null = null

  constructor(private readonly deps: CloneDeps) {}

  current(): CloneJob | null {
    return this.job
  }

  async scan(hostId: string): Promise<CloneScan> {
    const side = await this.open(hostId)
    try {
      const result = await runRoot(side.client, SCAN_SCRIPT, side.password, {
        timeoutMs: SCAN_TIMEOUT,
        fullStdout: true
      })
      if (!result.stdout.includes('@@end'))
        throw new Error(`Pemindaian tidak selesai. ${tailLines(result.stderr, 4)}`)
      const { scan, details } = parseScan(result.stdout, { id: side.host.id, name: side.host.name })
      this.details.set(hostId, details)
      this.scans.set(hostId, scan)
      return scan
    } finally {
      side.client.end()
    }
  }

  async checkTarget(hostId: string): Promise<CloneTarget> {
    const side = await this.open(hostId)
    try {
      const result = await runRoot(side.client, TARGET_SCRIPT, side.password, {
        timeoutMs: 120_000,
        fullStdout: true
      })
      return parseTarget(result.stdout, { id: side.host.id, name: side.host.name })
    } finally {
      side.client.end()
    }
  }

  async start(request: CloneRequest): Promise<CloneJob> {
    if (this.job?.status === 'running') throw new Error('Masih ada clone yang berjalan.')
    if (request.sourceId === request.targetId)
      throw new Error('Server lama dan server baru harus berbeda.')
    const details = this.details.get(request.sourceId)
    const scan = this.scans.get(request.sourceId)
    if (!details || !scan) throw new Error('Pindai server lama dulu.')

    const hosts = await this.deps.inventory.listHosts()
    const sourceHost = hosts.find((h) => h.id === request.sourceId)
    const targetHost = hosts.find((h) => h.id === request.targetId)
    if (!sourceHost || !targetHost) throw new Error('Host tidak ditemukan di Inventory.')

    const selected = new Set(request.items)
    const steps = STEPS.filter((s) => s.when({ selected, details }))
    this.job = {
      id: randomUUID(),
      sourceId: sourceHost.id,
      targetId: targetHost.id,
      source: sourceHost.name,
      target: targetHost.name,
      status: 'running',
      steps: steps.map((s) => ({ id: s.id, label: s.label, status: 'pending' })),
      startedAt: new Date().toISOString(),
      notes: []
    }
    this.controller = new AbortController()
    void this.execute(this.job, steps, request, details, scan, this.controller.signal)
    return this.job
  }

  cancel(): void {
    this.controller?.abort()
  }

  private async execute(
    job: CloneJob,
    defs: StepDef[],
    request: CloneRequest,
    details: ScanDetails,
    scan: CloneScan,
    signal: AbortSignal
  ): Promise<void> {
    let source: Side | null = null
    let target: Side | null = null
    let targetInfo: CloneTarget | null = null
    const selected = new Set(request.items)

    try {
      for (const def of defs) {
        const step = job.steps.find((s) => s.id === def.id)!
        if (signal.aborted) break
        step.status = 'running'
        step.startedAt = new Date().toISOString()
        this.emit(true)
        const log = (text: string): void => {
          step.log = ((step.log ?? '') + text).slice(-LOG_MAX)
          this.emit()
        }

        try {
          if (def.id === 'prepare') {
            ;[source, target] = await Promise.all([
              this.open(job.sourceId),
              this.open(job.targetId)
            ])
            const check = await runRoot(target.client, TARGET_SCRIPT, target.password, {
              timeoutMs: 120_000,
              fullStdout: true,
              signal
            })
            await runRoot(source.client, 'true', source.password, { timeoutMs: 60_000, signal })
            targetInfo = parseTarget(check.stdout, { id: target.host.id, name: target.host.name })
            const needKb = scan.items
              .filter((i) => selected.has(i.id))
              .reduce((sum, i) => sum + (i.sizeKb ?? 0), 0)
            step.detail = `${scan.os.pretty} → ${targetInfo.os.pretty}, ruang kosong ${formatBytes(targetInfo.freeKb * 1024)}, perlu sekitar ${formatBytes(needKb * 1024)}`
            if (needKb > targetInfo.freeKb)
              throw new Error(
                `Disk server baru tidak cukup: perlu sekitar ${formatBytes(needKb * 1024)}, tersedia ${formatBytes(targetInfo.freeKb * 1024)}.`
              )
            step.status = 'done'
          } else {
            const status = await def.run({
              source: source!,
              target: target!,
              details,
              scan,
              targetInfo: targetInfo!,
              selected,
              request,
              signal,
              step,
              log
            })
            step.status = status ?? 'done'
          }
        } catch (error) {
          if (signal.aborted) {
            step.status = 'failed'
            step.detail = 'Dibatalkan.'
            break
          }
          step.status = 'failed'
          step.detail = toMessage(error)
          log(`\n${toMessage(error)}\n`)
          // Tanpa persiapan (koneksi/akses root), langkah lain tidak mungkin berjalan.
          if (def.id === 'prepare' || error instanceof NoRootError) {
            for (const rest of job.steps) if (rest.status === 'pending') rest.status = 'skipped'
            break
          }
        } finally {
          step.finishedAt = new Date().toISOString()
          this.emit(true)
        }
      }

      for (const rest of job.steps) if (rest.status === 'pending') rest.status = 'skipped'
      job.status = signal.aborted
        ? 'cancelled'
        : job.steps.some((s) => s.status === 'failed')
          ? 'failed'
          : 'done'
      job.notes = this.notes(job, scan, (target as Side | null)?.host.address ?? null)
    } catch (error) {
      job.status = 'failed'
      job.notes = [toMessage(error)]
    } finally {
      job.finishedAt = new Date().toISOString()
      source?.client.end()
      target?.client.end()
      this.controller = null
      this.emit(true)
    }
  }

  private notes(job: CloneJob, scan: CloneScan, address: string | null): string[] {
    const notes: string[] = []
    if (job.status === 'done' || job.status === 'failed') {
      notes.push(
        `Cek aplikasi di server baru lewat IP-nya dulu (atau edit file hosts di komputer Anda) sebelum memindahkan DNS.`
      )
      if (scan.domains.length)
        notes.push(
          `Arahkan DNS ${scan.domains.slice(0, 8).join(', ')}${scan.domains.length > 8 ? ', dan lainnya' : ''} ke IP ${address ?? 'server baru'}. Sertifikat SSL diperpanjang otomatis setelah DNS mengarah ke server baru.`
        )
      notes.push(
        'Server lama tidak diubah. Matikan atau hapus setelah server baru berjalan beberapa hari tanpa masalah.'
      )
      notes.push(...scan.manual.filter((m) => !m.startsWith('Alamat IP')))
    }
    return notes
  }

  private async open(hostId: string): Promise<Side> {
    const host = await this.deps.connector.findHost(hostId)
    if (host.becomeMethod === 'su')
      throw new Error(`${host.name} memakai su. Clone server butuh login root atau sudo.`)
    const [client, password] = await Promise.all([
      this.deps.connector.connect(host),
      this.deps.inventory.sudoPasswordFor(host.id)
    ])
    return { host, client, password }
  }

  private emit(now = false): void {
    if (!this.job) return
    if (now) {
      if (this.emitTimer) clearTimeout(this.emitTimer)
      this.emitTimer = null
      this.deps.events.emit(IpcChannels.clone.progress, structuredClone(this.job))
      return
    }
    if (this.emitTimer) return
    this.emitTimer = setTimeout(() => this.emit(true), EMIT_MS)
  }
}

/* ---------- Langkah ---------- */

const has =
  (id: string) =>
  (ctx: { selected: Set<string> }): boolean =>
    ctx.selected.has(id)

async function sh(
  ctx: StepContext,
  side: 'source' | 'target',
  script: string,
  timeoutMs = LONG
): Promise<string> {
  const s = ctx[side]
  const result = await runRoot(s.client, script, s.password, {
    timeoutMs,
    signal: ctx.signal,
    onOutput: (text) => ctx.log(hidden(text))
  })
  return result.stdout + '\n' + result.stderr
}

/** Alirkan tar dari sumber ke tujuan dengan progres byte. */
async function copy(
  ctx: StepContext,
  paths: string[],
  excludes: string[],
  options: { skipExisting?: boolean; source?: string; target?: string } = {}
): Promise<CloneStepStatus> {
  const result = await pipeRoot(
    {
      client: ctx.source.client,
      command: options.source ?? tarSource(paths, excludes),
      password: ctx.source.password
    },
    {
      client: ctx.target.client,
      command: options.target ?? tarTarget('/', options.skipExisting),
      password: ctx.target.password
    },
    {
      signal: ctx.signal,
      onBytes: (bytes) => {
        ctx.step.bytes = bytes
        ctx.step.detail = `${formatBytes(bytes)} terkirim (terkompresi)`
        ctx.log('')
      }
    }
  )
  const status = tarStatus(result)
  ctx.step.detail = `${formatBytes(result.bytes)} disalin${status === 'warning' ? ', beberapa file berubah saat dibaca' : ''}`
  const noise = tailLines(result.target.stderr, 6)
  if (noise) ctx.log(noise + '\n')
  return status
}

const STEPS: StepDef[] = [
  {
    id: 'prepare',
    label: 'Persiapan: koneksi, akses root, dan ruang disk',
    when: () => true,
    run: async () => {}
  },
  {
    id: 'system',
    label: 'Zona waktu dan swap',
    when: has('system'),
    run: async (ctx) => {
      const out = await sh(
        ctx,
        'target',
        systemScript(ctx.details.timezone, ctx.details.swapBytes),
        600_000
      )
      return outcome(out)
    }
  },
  {
    id: 'repos',
    label: 'Repository APT tambahan',
    when: has('repos'),
    run: (ctx) => copy(ctx, REPO_PATHS, [], { skipExisting: true })
  },
  {
    id: 'packages',
    label: 'Pasang paket',
    when: has('packages'),
    run: async (ctx) => {
      const out = await sh(ctx, 'target', packagesScript(ctx.details.packages))
      const skipped = [...out.matchAll(/^@@skip (\S+)/gm)].map((m) => m[1])
      const code = /@@code (\d+)/.exec(out)?.[1]
      ctx.step.detail =
        `${ctx.details.packages.length - skipped.length} paket dipasang` +
        (skipped.length
          ? `, ${skipped.length} tidak tersedia di server baru: ${skipped.slice(0, 10).join(', ')}`
          : '')
      if (code && code !== '0') throw new Error(`apt-get gagal (kode ${code}). Lihat log.`)
      return skipped.length ? 'warning' : 'done'
    }
  },
  {
    id: 'snaps',
    label: 'Paket Snap',
    when: has('snaps'),
    run: async (ctx) => outcome(await sh(ctx, 'target', snapsScript(ctx.details.snaps)))
  },
  {
    id: 'users',
    label: 'User Linux, password, SSH key, dan sudoers',
    when: has('users'),
    run: async (ctx) => {
      const result = await pipeRoot(
        { client: ctx.source.client, command: USERS_SOURCE, password: ctx.source.password },
        {
          client: ctx.target.client,
          command: usersTarget(ctx.target.host.user || 'root'),
          password: ctx.target.password
        },
        { signal: ctx.signal }
      )
      ctx.log(hidden(result.target.stdout + result.target.stderr))
      const created = (result.target.stdout.match(/ dibuat$/gm) ?? []).length
      const keys = (result.target.stdout.match(/^SSH key ditambahkan/gm) ?? []).length
      ctx.step.detail = `${created} user dibuat, ${keys} SSH key ditambahkan`
      return outcome(result.target.stdout)
    }
  },
  {
    id: 'configs',
    label: 'Konfigurasi layanan (/etc)',
    when: has('configs'),
    run: (ctx) => copy(ctx, configPaths(ctx.details), CONFIG_EXCLUDES)
  },
  {
    id: 'ssl',
    label: "Sertifikat SSL (Let's Encrypt)",
    when: has('ssl'),
    run: (ctx) => copy(ctx, ['/etc/letsencrypt'], [])
  },
  {
    id: 'paths',
    label: 'Folder aplikasi dan data',
    when: (ctx) => [...ctx.selected].some((id) => id.startsWith('path:')),
    run: async (ctx) => {
      const paths = [...ctx.selected]
        .filter((id) => id.startsWith('path:'))
        .map((id) => id.slice(5))
      return copy(ctx, paths, HOME_EXCLUDES)
    }
  },
  {
    id: 'service-files',
    label: 'File service, timer, dan cron job',
    when: has('services'),
    run: (ctx) => copy(ctx, SERVICE_PATHS, SERVICE_EXCLUDES)
  },
  {
    id: 'postgresql',
    label: 'Database PostgreSQL (semua database, user, dan password)',
    when: has('postgresql'),
    run: async (ctx) => {
      await sh(ctx, 'target', PG_PREPARE, 1_800_000)
      const result = await pipeRoot(
        { client: ctx.source.client, command: PG_SOURCE, password: ctx.source.password },
        { client: ctx.target.client, command: PG_TARGET, password: ctx.target.password },
        {
          signal: ctx.signal,
          onBytes: (b) => ((ctx.step.detail = `${formatBytes(b)} dump terkirim`), ctx.log(''))
        }
      )
      const errors = hidden(result.target.stdout).trim()
      if (errors) ctx.log(errors + '\n')
      if (result.source.code !== 0 && !result.bytes)
        throw new Error(`pg_dumpall gagal di server lama.\n${tailLines(result.source.stderr, 6)}`)
      ctx.step.detail = `${formatBytes(result.bytes)} dump dipulihkan${errors ? `, ${errors.split('\n').length} galat (lihat log)` : ''}`
      return errors ? 'warning' : 'done'
    }
  },
  {
    id: 'mysql',
    label: 'Database MySQL / MariaDB (database, user, dan hak akses)',
    when: has('mysql'),
    run: async (ctx) => {
      await sh(ctx, 'target', MYSQL_PREPARE, 1_800_000)
      const result = await pipeRoot(
        { client: ctx.source.client, command: MYSQL_SOURCE, password: ctx.source.password },
        { client: ctx.target.client, command: MYSQL_TARGET, password: ctx.target.password },
        {
          signal: ctx.signal,
          onBytes: (b) => ((ctx.step.detail = `${formatBytes(b)} dump terkirim`), ctx.log(''))
        }
      )
      const errors = hidden(result.target.stdout).trim()
      if (errors) ctx.log(errors + '\n')
      ctx.step.detail = `${formatBytes(result.bytes)} dump dipulihkan${errors ? ', ada galat (lihat log)' : ''}`
      return errors ? 'warning' : 'done'
    }
  },
  {
    id: 'docker',
    label: 'Docker: volume dan project compose',
    when: has('docker'),
    run: async (ctx) => {
      await sh(ctx, 'target', DOCKER_INSTALL, 1_800_000)
      const volumes = ctx.details.volumes
      let status: CloneStepStatus = 'done'
      if (volumes.length) {
        const labels = await runRoot(
          ctx.source.client,
          volumeLabelsSource(volumes),
          ctx.source.password,
          {
            timeoutMs: 120_000,
            signal: ctx.signal,
            fullStdout: true
          }
        )
        const parsed = labels.stdout
          .split('\n')
          .filter((l) => l.includes('\t'))
          .map((l) => {
            const [name, raw] = l.split('\t')
            return { name, labels: raw.split(';').filter(Boolean) }
          })
        await sh(ctx, 'target', volumesCreateTarget(parsed), 300_000)
        ctx.log(
          ctx.request.stopContainers
            ? 'Container di server lama dihentikan sebentar selama volume disalin, lalu dinyalakan lagi.\n'
            : 'Volume disalin sambil container tetap berjalan.\n'
        )
        status = await copy(ctx, [], [], {
          source: volumesSource(volumes, ctx.request.stopContainers),
          target: volumesTarget()
        })
      }
      // Folder project compose yang belum ikut disalin lewat folder aplikasi.
      const copied = [...ctx.selected]
        .filter((id) => id.startsWith('path:'))
        .map((id) => id.slice(5))
      const extra = ctx.details.composeProjects
        .map((p) => p.dir)
        .filter((dir) => !copied.some((c) => dir === c || dir.startsWith(c + '/')))
      if (extra.length) await copy(ctx, [...new Set(extra)], HOME_EXCLUDES)
      const out = await sh(ctx, 'target', composeUpScript(ctx.details.composeProjects))
      const failed = [...out.matchAll(/^@@project (\S+) ([1-9]\d*)/gm)].map((m) => m[1])
      const missing = [...out.matchAll(/^@@missing (\S+)/gm)].map((m) => m[1])
      ctx.step.detail = `${volumes.length} volume, ${ctx.details.composeProjects.length - failed.length - missing.length} project berjalan${failed.length ? `, gagal: ${failed.join(', ')}` : ''}`
      return failed.length || missing.length ? 'warning' : status
    }
  },
  {
    id: 'services',
    label: 'Aktifkan dan nyalakan service',
    when: (ctx) => ctx.selected.has('services') || ctx.selected.has('configs'),
    run: async (ctx) => {
      const out = await sh(ctx, 'target', servicesScript(ctx.details.enabled), 1_800_000)
      const failed = [...out.matchAll(/^@@fail (\S+)/gm)].map((m) => m[1])
      const active = (out.match(/ aktif$/gm) ?? []).length
      ctx.step.detail = /systemd tidak berjalan/.test(out)
        ? 'systemd tidak berjalan di server baru, jadi service tidak bisa dinyalakan.'
        : `${active} service aktif${failed.length ? `, gagal: ${failed.join(', ')}` : ''}`
      return outcome(out)
    }
  },
  {
    id: 'pm2',
    label: 'Pulihkan proses PM2',
    when: (ctx) =>
      ctx.details.pm2Homes.some((h) =>
        [...ctx.selected].some(
          (id) => id.startsWith('path:') && (h === id.slice(5) || h.startsWith(id.slice(5) + '/'))
        )
      ),
    run: async (ctx) => outcome(await sh(ctx, 'target', pm2Script(ctx.details.pm2Homes), 900_000))
  },
  {
    id: 'firewall',
    label: 'Aturan firewall (UFW)',
    when: has('firewall'),
    run: async (ctx) =>
      outcome(
        await sh(
          ctx,
          'target',
          firewallScript(ctx.details.ufw.rules, ctx.details.ufw.active, ctx.targetInfo.sshPort),
          300_000
        )
      )
  },
  {
    id: 'verify',
    label: 'Pemeriksaan akhir',
    when: () => true,
    run: async (ctx) => {
      const [src, dst] = await Promise.all([
        runRoot(ctx.source.client, VERIFY_SCRIPT, ctx.source.password, {
          timeoutMs: 120_000,
          fullStdout: true
        }),
        runRoot(ctx.target.client, VERIFY_SCRIPT, ctx.target.password, {
          timeoutMs: 120_000,
          fullStdout: true
        })
      ])
      const a = sections(src.stdout)
      const b = sections(dst.stdout)
      const failed = (b.get('failed') ?? []).filter((u) => !(a.get('failed') ?? []).includes(u))
      const targetPorts = new Set(b.get('ports') ?? [])
      const missing = (a.get('ports') ?? []).filter((p) => !targetPorts.has(p) && p !== '22')
      const lines = [
        failed.length
          ? `Service gagal di server baru: ${failed.join(', ')}`
          : 'Tidak ada service yang gagal.',
        missing.length
          ? `Port yang terbuka di server lama tapi belum di server baru: ${missing.join(', ')}`
          : 'Semua port yang didengarkan server lama juga didengarkan server baru.'
      ]
      ctx.log(lines.join('\n') + '\n')
      ctx.step.detail = lines.join(' ')
      return failed.length || missing.length ? 'warning' : 'done'
    }
  }
]
