import { randomUUID } from 'node:crypto'
import type { Client } from 'ssh2'
import { DB_ENGINE_LABEL, nativeDb, resolveDbModes } from '@shared/clone-db'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type {
  CloneAgent,
  CloneAgentStatus,
  CloneAiCommand,
  CloneApproval,
  CloneJob,
  ClonePlan,
  ClonePlanRequest,
  CloneRequest,
  CloneScan,
  CloneStep,
  CloneStepStatus,
  CloneTarget,
  Host
} from '@shared/types'
import { checkCli, CLI_LABEL } from '../ai/cli'
import type { EventBus } from '../app/event-bus'
import {
  analysisText,
  askAgent,
  cleanExclude,
  dangerReason,
  FIX_SYSTEM,
  fixPrompt,
  needsReview,
  parseFix,
  parsePlan,
  type ParsedPlan,
  PLAN_SYSTEM,
  planPrompt,
  SUMMARY_SYSTEM,
  summaryPrompt
} from '../clone/ai'
import { cleanFacts, FACTS_SCRIPT } from '../clone/facts'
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
  containerDumpSource,
  configPaths,
  DOCKER_INSTALL,
  firewallScript,
  freeDbPortsScript,
  HOME_EXCLUDES,
  loginFilesScript,
  loginGroupsScript,
  loginMapScript,
  userGroupsSource,
  removeOldLoginScript,
  sudoRepairScript,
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
  IPV6_SOURCE,
  IPV6_ENABLE_TARGET,
  NETWORKS_SOURCE,
  networksTarget,
  IMAGES_LOAD_TARGET,
  imagesSaveSource,
  projectImagesSource,
  missingImagesTarget,
  volumeLabelsSource,
  volumesCreateTarget,
  volumesSource,
  volumesTarget
} from '../clone/steps'
import type { HostConnector } from '../ssh/host-connector'
import type { InventoryService } from './inventory.service'
import type { SettingsService } from './settings.service'
import { t } from '../app/locale'
import { tk } from '@shared/i18n'

interface CloneDeps {
  inventory: InventoryService
  connector: HostConnector
  settings: SettingsService
  events: EventBus
}

/** Rencana AI beserta fakta server yang dipakai menyusunnya (untuk diagnosis saat berjalan). */
interface PlanRuntime {
  plan: ClonePlan
  sourceFacts: string
  targetFacts: string
}

/** AI yang mengawasi job yang sedang berjalan. */
interface Supervisor {
  agent: CloneAgent
  model: string
  autoFix: boolean
  runtime: PlanRuntime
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
  job: CloneJob
}

interface WhenContext {
  selected: Set<string>
  details: ScanDetails
  /** User SSH (login) server lama dan server baru. */
  logins: { source: string; target: string }
}

/** User login server lama tidak dibuat di server baru; miliknya dialihkan ke user login baru. */
const mapsLogin = (l: WhenContext['logins']): boolean =>
  l.target !== 'root' && l.source !== 'root' && l.source !== l.target

interface StepDef {
  id: string
  label: string
  /** Langkah berjalan bila fungsi ini benar. */
  when: (ctx: WhenContext) => boolean
  run: (ctx: StepContext) => Promise<CloneStepStatus | void>
}

const SCAN_TIMEOUT = 300_000
const FACTS_TIMEOUT = 240_000
const AI_COMMAND_TIMEOUT = 20 * 60_000
/** Batas putaran perbaikan AI per clone, supaya tidak berputar tanpa akhir. */
const MAX_REPAIRS = 6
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
      ? t('Disk server baru penuh.')
      : t('Penyalinan gagal.')
    throw new Error(`${reason}\n${tailLines(result.target.stderr + '\n' + result.source.stderr)}`)
  }
  return tar === 1 || untar === 1 ? 'warning' : 'done'
}

/** Server database tujuan tidak bisa dihubungi: dump tidak dipulihkan, jadi langkahnya gagal. */
function noDatabase(output: string): void {
  const reason = /^@@nodb (.+)$/m.exec(output)?.[1]
  if (reason) throw new Error(`${reason} ${t('Dump tidak dipulihkan.')}`)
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
  private readonly targets = new Map<string, CloneTarget>()
  private readonly plans = new Map<string, PlanRuntime>()
  private job: CloneJob | null = null
  private controller: AbortController | null = null
  private planController: AbortController | null = null
  private pendingApproval: { id: string; resolve: (allowed: boolean) => void } | null = null
  /** Bahan clone terakhir, supaya langkahnya bisa diulang tanpa mengulang semuanya. */
  private last: {
    jobId: string
    defs: StepDef[]
    request: CloneRequest
    details: ScanDetails
    scan: CloneScan
  } | null = null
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
        throw new Error(`${t('Pemindaian tidak selesai.')} ${tailLines(result.stderr, 4)}`)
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
      const target = parseTarget(result.stdout, { id: side.host.id, name: side.host.name })
      this.targets.set(hostId, target)
      return target
    } finally {
      side.client.end()
    }
  }

  /** Claude Code dan Codex: terpasang dan sudah login atau belum. */
  async agents(): Promise<CloneAgentStatus[]> {
    const kinds: CloneAgent[] = ['claude', 'codex']
    return Promise.all(
      kinds.map(async (agent) => {
        const status = await checkCli(agent).catch((error: unknown) => ({
          ok: false,
          message: toMessage(error),
          fix: undefined
        }))
        return { agent, label: CLI_LABEL[agent], ...status }
      })
    )
  }

  /**
   * AI membaca fakta kedua server (hanya membaca) lalu menyusun rencana: item yang disalin atau
   * dilewati, pola exclude, bentrokan, dan perintah persiapan/penyesuaian di server baru.
   * Analisis AI dialirkan ke tampilan selama disusun.
   */
  async plan(request: ClonePlanRequest): Promise<ClonePlan> {
    if (this.job?.status === 'running') throw new Error(t('Masih ada clone yang berjalan.'))
    if (request.sourceId === request.targetId)
      throw new Error(t('Server lama dan server baru harus berbeda.'))
    const scan = this.scans.get(request.sourceId)
    const details = this.details.get(request.sourceId)
    if (!scan || !details) throw new Error(t('Pindai server lama dulu.'))

    this.planController?.abort()
    const controller = new AbortController()
    this.planController = controller
    const signal = controller.signal
    const say = (text: string): void => this.deps.events.emit(IpcChannels.clone.planText, { text })

    try {
      say(`${t('Membaca port, service, container, situs web, dan folder di kedua server...')}\n\n`)
      const [sourceFacts, targetFacts] = await Promise.all([
        this.facts(request.sourceId, signal),
        this.facts(request.targetId, signal)
      ])
      if (signal.aborted) throw new Error(t('Dibatalkan.'))
      const { ai } = await this.deps.settings.getSettings()
      const model = request.agent === 'claude' ? ai.claudeModel : ai.codexModel
      const target = this.targets.get(request.targetId) ?? null
      const prompt = planPrompt({
        scan,
        details,
        target,
        sourceFacts,
        targetFacts,
        instructions: (request.instructions ?? '').trim().slice(0, 2000)
      })

      // Analisis ditampilkan langsung; blok JSON di belakangnya tidak.
      let raw = ''
      let shown = 0
      const onText = (text: string): void => {
        raw += text
        const visible = analysisText(raw)
        if (visible.length > shown && !raw.slice(shown).startsWith('```')) {
          say(visible.slice(shown))
          shown = visible.length
        }
      }
      raw = await askAgent({
        agent: request.agent,
        model,
        system: PLAN_SYSTEM,
        prompt,
        signal,
        onText
      })
      let parsed: ParsedPlan
      try {
        parsed = parsePlan(raw, scan, details)
      } catch {
        // Sekali lagi dengan pengingat format; jawaban pertama ikut sebagai konteks.
        say(`\n\n${t('Merapikan format rencana...')}\n`)
        raw = await askAgent({
          agent: request.agent,
          model,
          system: PLAN_SYSTEM,
          prompt: `${prompt}\n\nJawaban sebelumnya tidak berisi JSON yang valid:\n${raw.slice(-6000)}\n\nKirim ulang HANYA blok \`\`\`json sesuai format.`,
          signal
        })
        parsed = parsePlan(raw, scan, details)
      }

      const plan: ClonePlan = {
        id: randomUUID(),
        agent: request.agent,
        sourceId: request.sourceId,
        targetId: request.targetId,
        analysis: analysisText(raw).slice(0, 4000) || parsed.summary,
        ...parsed,
        createdAt: new Date().toISOString()
      }
      this.plans.clear()
      this.plans.set(plan.id, { plan, sourceFacts, targetFacts })
      return plan
    } finally {
      if (this.planController === controller) this.planController = null
    }
  }

  cancelPlan(): void {
    this.planController?.abort()
  }

  /** Jawaban pengguna untuk perbaikan AI yang menunggu persetujuan. */
  approve(approvalId: string, allowed: boolean): void {
    if (this.pendingApproval?.id === approvalId) this.pendingApproval.resolve(allowed)
  }

  async start(input: CloneRequest): Promise<CloneJob> {
    if (this.job?.status === 'running') throw new Error(t('Masih ada clone yang berjalan.'))
    const request: CloneRequest = {
      ...input,
      excludes: (input.excludes ?? []).map(cleanExclude).filter((e): e is string => Boolean(e))
    }
    if (request.sourceId === request.targetId)
      throw new Error(t('Server lama dan server baru harus berbeda.'))
    const scanned = this.details.get(request.sourceId)
    const scan = this.scans.get(request.sourceId)
    if (!scanned || !scan) throw new Error(t('Pindai server lama dulu.'))

    const hosts = await this.deps.inventory.listHosts()
    const sourceHost = hosts.find((h) => h.id === request.sourceId)
    const targetHost = hosts.find((h) => h.id === request.targetId)
    if (!sourceHost || !targetHost) throw new Error(t('Host tidak ditemukan di Inventory.'))

    // Database di container: tetap di Docker, atau dipindah ke database bawaan server baru.
    const modes = resolveDbModes(scan.dbContainers, request.dbModes)
    const dbNative = scan.dbContainers.filter((c) => modes[c.name] === 'native')
    const nativeVolumes = new Set(dbNative.flatMap((c) => c.volumes))
    // Data database yang dipindah tidak perlu ikut disalin sebagai file.
    request.excludes = [
      ...new Set([
        ...(request.excludes ?? []),
        ...dbNative
          .flatMap((c) => c.binds)
          .map(cleanExclude)
          .filter((e): e is string => Boolean(e))
      ])
    ]
    request.dbModes = modes

    // Volume dan project compose yang dipilih (undefined: semua).
    const details: ScanDetails = {
      ...scanned,
      volumes: (request.volumes
        ? scanned.volumes.filter((v) => request.volumes!.includes(v))
        : scanned.volumes
      ).filter((v) => !nativeVolumes.has(v)),
      composeProjects: request.projects
        ? scanned.composeProjects.filter((p) => request.projects!.includes(p.name))
        : scanned.composeProjects,
      dbNative,
      dbDocker: scan.dbContainers.filter((c) => modes[c.name] !== 'native')
    }

    let supervisor: Supervisor | null = null
    if (request.ai) {
      const runtime = this.plans.get(request.ai.planId)
      if (
        !runtime ||
        runtime.plan.sourceId !== request.sourceId ||
        runtime.plan.targetId !== request.targetId
      )
        throw new Error(t('Rencana AI sudah kedaluwarsa. Susun ulang rencananya.'))
      const { ai } = await this.deps.settings.getSettings()
      supervisor = {
        agent: runtime.plan.agent,
        model: runtime.plan.agent === 'claude' ? ai.claudeModel : ai.codexModel,
        autoFix: request.ai.autoFix,
        runtime
      }
    }

    const selected = new Set(request.items)
    const logins = { source: sourceHost.user || 'root', target: targetHost.user || 'root' }
    let defs = STEPS.filter((s) => s.when({ selected, details, logins }))
    if (supervisor && request.ai) {
      const enabled = new Set(request.ai.commands)
      const before = supervisor.runtime.plan.before.filter((c) => enabled.has(c.id))
      const after = supervisor.runtime.plan.after.filter((c) => enabled.has(c.id))
      const extra: StepDef[] = []
      if (before.length)
        extra.push(commandsStep('ai-before', tk('AI: persiapan server baru'), before))
      defs = [defs[0], ...extra, ...defs.slice(1)]
      if (after.length) {
        const at = defs.findIndex((d) => d.id === 'verify')
        defs.splice(
          at,
          0,
          commandsStep('ai-after', tk('AI: penyesuaian setelah semua tersalin'), after)
        )
      }
      defs.push(this.summaryStep(supervisor))
    }

    this.job = {
      id: randomUUID(),
      sourceId: sourceHost.id,
      targetId: targetHost.id,
      source: sourceHost.name,
      target: targetHost.name,
      status: 'running',
      steps: defs.map((s) => ({ id: s.id, label: s.label, status: 'pending' })),
      startedAt: new Date().toISOString(),
      notes: [],
      agent: supervisor?.agent,
      approval: null
    }
    this.controller = new AbortController()
    this.last = { jobId: this.job.id, defs, request, details, scan }
    void this.execute(this.job, defs, request, details, scan, this.controller.signal, supervisor)
    return this.job
  }

  /**
   * Ulangi satu langkah yang gagal atau bermasalah. Bila clone sempat berhenti di langkah itu,
   * langkah sesudahnya yang terlewati ikut dijalankan.
   */
  retryStep(stepId: string): CloneJob {
    const job = this.job
    const last = this.last
    if (!job || !last || last.jobId !== job.id)
      throw new Error(t('Data clone ini sudah tidak tersedia. Jalankan clone lagi.'))
    if (job.status === 'running') throw new Error(t('Clone masih berjalan.'))
    const at = last.defs.findIndex((d) => d.id === stepId)
    if (at < 0 || stepId === 'prepare' || stepId === 'ai-summary')
      throw new Error(t('Langkah ini tidak bisa diulang sendiri.'))
    const defs = last.defs
      .slice(at)
      .filter(
        (d, i) =>
          i === 0 ||
          (d.id !== 'ai-summary' && job.steps.find((s) => s.id === d.id)?.status === 'skipped')
      )
    this.controller = new AbortController()
    job.status = 'running'
    job.finishedAt = undefined
    for (const d of defs) {
      const step = job.steps.find((s) => s.id === d.id)
      if (step)
        Object.assign(step, { status: 'pending', detail: undefined, log: undefined, ai: undefined })
    }
    this.emit(true)
    void this.rerun(job, defs, last, this.controller.signal)
    return job
  }

  private async rerun(
    job: CloneJob,
    defs: StepDef[],
    last: NonNullable<CloneService['last']>,
    signal: AbortSignal
  ): Promise<void> {
    let source: Side | null = null
    let target: Side | null = null
    try {
      ;[source, target] = await Promise.all([this.open(job.sourceId), this.open(job.targetId)])
      const check = await runRoot(target.client, TARGET_SCRIPT, target.password, {
        timeoutMs: 120_000,
        fullStdout: true,
        signal
      })
      const targetInfo = parseTarget(check.stdout, { id: target.host.id, name: target.host.name })
      for (const def of defs) {
        if (signal.aborted) break
        const step = job.steps.find((s) => s.id === def.id)
        if (!step) continue
        step.status = 'running'
        step.startedAt = new Date().toISOString()
        step.finishedAt = undefined
        this.emit(true)
        const log = (text: string): void => {
          step.log = ((step.log ?? '') + text).slice(-LOG_MAX)
          this.emit()
        }
        let stop = false
        try {
          const status = await def.run({
            source,
            target,
            details: last.details,
            scan: last.scan,
            targetInfo,
            selected: new Set(last.request.items),
            request: last.request,
            signal,
            step,
            log,
            job
          })
          step.status = status ?? 'done'
        } catch (error) {
          step.status = 'failed'
          step.detail = signal.aborted ? t('Dibatalkan.') : toMessage(error)
          log(`\n${step.detail}\n`)
          stop = signal.aborted || error instanceof NoRootError
        } finally {
          step.finishedAt = new Date().toISOString()
          this.emit(true)
        }
        if (stop) break
      }
    } catch (error) {
      const first = job.steps.find((s) => s.id === defs[0]?.id)
      if (first) {
        first.status = 'failed'
        first.detail = toMessage(error)
      }
    } finally {
      for (const step of job.steps) if (step.status === 'pending') step.status = 'skipped'
      job.status = signal.aborted
        ? 'cancelled'
        : job.steps.some((s) => s.status === 'failed' && !s.id.startsWith('ai-'))
          ? 'failed'
          : 'done'
      job.notes = this.notes(job, last.scan, (target as Side | null)?.host.address ?? null)
      job.finishedAt = new Date().toISOString()
      ;(source as Side | null)?.client.end()
      ;(target as Side | null)?.client.end()
      this.controller = null
      this.emit(true)
    }
  }

  cancel(): void {
    this.controller?.abort()
  }

  /**
   * Pulihkan akses root user login server baru setelah sudoers-nya tertimpa sudoers server lama.
   * Masuk ke server baru sebagai user login server lama (ikut dibuat clone, dengan key dan sudo
   * dari server lama), kembalikan sudo user login baru, lalu hapus user lama itu.
   */
  async repairAccess(
    sourceId: string,
    targetId: string
  ): Promise<{ message: string; log: string }> {
    if (this.job?.status === 'running') throw new Error(t('Clone masih berjalan.'))
    if (!sourceId || !targetId || sourceId === targetId)
      throw new Error(t('Pilih server lama dan server baru dulu.'))
    const [source, target] = await Promise.all([
      this.deps.connector.findHost(sourceId),
      this.deps.connector.findHost(targetId)
    ])
    const login = target.user || 'root'
    const old = source.user || 'root'
    if (login === 'root' || old === 'root' || login === old)
      throw new Error(
        t(
          'Tidak bisa dipulihkan otomatis karena {host} login sebagai {user}. Simpan password sudo di Edit host.',
          { host: target.name, user: login }
        )
      )

    let log = ''
    let hasRoot = false
    const side = await this.open(target.id)
    try {
      await runRoot(side.client, 'true', side.password, { timeoutMs: 60_000 })
      hasRoot = true
    } catch (error) {
      if (!(error instanceof NoRootError)) throw error
    } finally {
      side.client.end()
    }

    if (!hasRoot) {
      // Alamat server baru, tetapi user dan cara login (key, passphrase, password) milik server lama.
      const client = await this.deps.connector
        .connect({
          ...target,
          id: source.id,
          user: old,
          privateKeyPath: source.privateKeyPath,
          hasPassphrase: source.hasPassphrase,
          authMethod: source.authMethod,
          hasPassword: source.hasPassword
        })
        .catch((error: unknown) => {
          throw new Error(
            t(
              'Tidak bisa masuk ke {host} sebagai {old}: {error} Pulihkan manual lewat panel VPS, atau simpan password sudo {user} di Edit host.',
              { host: target.name, old, error: toMessage(error), user: login }
            )
          )
        })
      try {
        const result = await runRoot(
          client,
          sudoRepairScript(login, old),
          await this.deps.inventory.sudoPasswordFor(source.id),
          { timeoutMs: 120_000 }
        )
        log += result.stdout
        if (!result.stdout.includes('@@ok'))
          throw new Error(
            `${t('Sudo {user} belum pulih.', { user: login })}\n${tailLines(result.stdout + result.stderr, 6)}`
          )
      } finally {
        client.end()
      }
    }

    const again = await this.open(target.id)
    try {
      const result = await runRoot(again.client, removeOldLoginScript(old), again.password, {
        timeoutMs: 120_000
      })
      log += result.stdout
    } finally {
      again.client.end()
    }
    return {
      message: /dihapus/.test(log)
        ? t('{user} bisa sudo lagi di {host} dan user {old} sudah dihapus. Jalankan clone lagi.', {
            user: login,
            host: target.name,
            old
          })
        : t('{user} bisa sudo lagi di {host}. Jalankan clone lagi.', {
            user: login,
            host: target.name
          }),
      log: hidden(log)
        .replace(/^@@ok$/m, '')
        .trim()
    }
  }

  private async facts(hostId: string, signal: AbortSignal): Promise<string> {
    const side = await this.open(hostId)
    try {
      const result = await runRoot(side.client, FACTS_SCRIPT, side.password, {
        timeoutMs: FACTS_TIMEOUT,
        fullStdout: true,
        signal
      })
      return cleanFacts(result.stdout)
    } finally {
      side.client.end()
    }
  }

  private async execute(
    job: CloneJob,
    defs: StepDef[],
    request: CloneRequest,
    details: ScanDetails,
    scan: CloneScan,
    signal: AbortSignal,
    supervisor: Supervisor | null
  ): Promise<void> {
    let source: Side | null = null
    let target: Side | null = null
    let targetInfo: CloneTarget | null = null
    const selected = new Set(request.items)
    let repairs = 0

    /** Jalankan satu langkah. `stop`: langkah lain tidak mungkin berjalan. */
    const runStep = async (def: StepDef, step: CloneStep): Promise<'stop' | 'ok'> => {
      step.status = 'running'
      step.startedAt = new Date().toISOString()
      step.finishedAt = undefined
      this.emit(true)
      const log = (text: string): void => {
        step.log = ((step.log ?? '') + text).slice(-LOG_MAX)
        this.emit()
      }
      try {
        if (def.id === 'prepare') {
          ;[source, target] = await Promise.all([this.open(job.sourceId), this.open(job.targetId)])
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
          step.detail = t('{from} → {to}, ruang kosong {free}, perlu sekitar {need}', {
            from: scan.os.pretty,
            to: targetInfo.os.pretty,
            free: formatBytes(targetInfo.freeKb * 1024),
            need: formatBytes(needKb * 1024)
          })
          if (needKb > targetInfo.freeKb)
            throw new Error(
              t('Disk server baru tidak cukup: perlu sekitar {need}, tersedia {free}.', {
                need: formatBytes(needKb * 1024),
                free: formatBytes(targetInfo.freeKb * 1024)
              })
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
            log,
            job
          })
          step.status = status ?? 'done'
        }
        return 'ok'
      } catch (error) {
        step.status = 'failed'
        if (signal.aborted) {
          step.detail = t('Dibatalkan.')
          return 'stop'
        }
        step.detail = toMessage(error)
        log(`\n${toMessage(error)}\n`)
        // Tanpa persiapan (koneksi/akses root), langkah lain tidak mungkin berjalan.
        return def.id === 'prepare' || error instanceof NoRootError ? 'stop' : 'ok'
      } finally {
        step.finishedAt = new Date().toISOString()
        this.emit(true)
      }
    }

    try {
      for (const def of defs) {
        if (signal.aborted) break
        const step = job.steps.find((s) => s.id === def.id)!
        if ((await runStep(def, step)) === 'stop') {
          for (const rest of job.steps) if (rest.status === 'pending') rest.status = 'skipped'
          break
        }
        const troubled = step.status === 'failed' || step.status === 'warning'
        if (
          supervisor &&
          troubled &&
          !signal.aborted &&
          def.id !== 'prepare' &&
          !def.id.startsWith('ai-') &&
          repairs < MAX_REPAIRS
        ) {
          repairs++
          await this.repair({
            job,
            def,
            step,
            supervisor,
            signal,
            target: target!,
            rerun: () => runStep(def, step)
          })
        }
      }

      for (const rest of job.steps) if (rest.status === 'pending') rest.status = 'skipped'
      job.status = signal.aborted
        ? 'cancelled'
        : job.steps.some((s) => s.status === 'failed' && !s.id.startsWith('ai-'))
          ? 'failed'
          : 'done'
      job.notes = this.notes(job, scan, (target as Side | null)?.host.address ?? null)
    } catch (error) {
      job.status = 'failed'
      job.notes = [toMessage(error)]
    } finally {
      job.finishedAt = new Date().toISOString()
      job.approval = null
      ;(source as Side | null)?.client.end()
      ;(target as Side | null)?.client.end()
      this.controller = null
      this.emit(true)
    }
  }

  /**
   * Langkah bermasalah: AI mendiagnosis dari log, lalu (dengan persetujuan, atau langsung bila
   * perbaikan otomatis diizinkan) menjalankan perbaikan di server baru dan mengulang langkahnya.
   */
  private async repair(input: {
    job: CloneJob
    def: StepDef
    step: CloneStep
    supervisor: Supervisor
    signal: AbortSignal
    target: Side
    rerun: () => Promise<'stop' | 'ok'>
  }): Promise<void> {
    const { job, def, step, supervisor, signal, target } = input
    const fixId = `ai-fix-${def.id}`
    const before = step.status
    step.ai = t('{agent} sedang memeriksa masalah ini...', { agent: CLI_LABEL[supervisor.agent] })
    this.emit(true)

    let fix
    try {
      const raw = await askAgent({
        agent: supervisor.agent,
        model: supervisor.model,
        system: FIX_SYSTEM,
        prompt: fixPrompt({
          step,
          planSummary: supervisor.runtime.plan.summary,
          sourceFacts: supervisor.runtime.sourceFacts,
          targetFacts: supervisor.runtime.targetFacts
        }),
        signal
      })
      fix = parseFix(raw, `${def.id}-`)
    } catch (error) {
      step.ai = signal.aborted
        ? undefined
        : t('AI tidak bisa memeriksa: {error}', { error: toMessage(error) })
      this.emit(true)
      return
    }
    const rejected = fix.rejected.map((r) =>
      t('{title} (ditolak: {reason})', { title: r.title, reason: r.reason })
    )
    step.ai = [
      fix.diagnosis,
      rejected.length ? t('Usulan ditolak Seasible: {list}', { list: rejected.join('; ') }) : ''
    ]
      .filter(Boolean)
      .join(' ')
    if (!fix.commands.length) {
      this.emit(true)
      return
    }

    const fixStep: CloneStep = {
      id: fixId,
      label: t('AI memperbaiki: {step}', { step: t(def.label) }),
      status: 'running',
      startedAt: new Date().toISOString()
    }
    job.steps.splice(job.steps.indexOf(step) + 1, 0, fixStep)

    const review = !supervisor.autoFix || fix.commands.some((c) => needsReview(c.command))
    if (review) {
      fixStep.detail = t('Menunggu persetujuan Anda.')
      const allowed = await this.waitApproval(
        job,
        {
          id: randomUUID(),
          stepId: fixId,
          title: t('Perbaiki "{step}"?', { step: t(def.label) }),
          reason: fix.diagnosis,
          commands: fix.commands.map((c) => ({ title: c.title, command: c.command }))
        },
        signal
      )
      if (!allowed) {
        fixStep.status = 'skipped'
        fixStep.detail = signal.aborted ? t('Dibatalkan.') : t('Tidak disetujui.')
        fixStep.finishedAt = new Date().toISOString()
        this.emit(true)
        return
      }
    }

    const log = (text: string): void => {
      fixStep.log = ((fixStep.log ?? '') + text).slice(-LOG_MAX)
      this.emit()
    }
    fixStep.detail = undefined
    try {
      fixStep.status = await runCommands(target, fix.commands, signal, log, fixStep)
    } catch (error) {
      fixStep.status = 'failed'
      fixStep.detail = toMessage(error)
    }
    fixStep.finishedAt = new Date().toISOString()
    this.emit(true)

    if (fix.retry && fixStep.status === 'done' && !signal.aborted) {
      step.log = `${step.log ?? ''}\n--- ${t('Diulang setelah perbaikan AI')} ---\n`.slice(-LOG_MAX)
      await input.rerun()
      step.ai = `${step.ai} ${
        step.status === 'done'
          ? t('Setelah diperbaiki, langkah ini berhasil.')
          : step.status === before
            ? t('Setelah diperbaiki dan diulang, masalahnya masih ada.')
            : t('Setelah diulang statusnya: {status}.', { status: step.status })
      }`
      this.emit(true)
    }
  }

  private waitApproval(
    job: CloneJob,
    approval: CloneApproval,
    signal: AbortSignal
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (allowed: boolean): void => {
        signal.removeEventListener('abort', onAbort)
        this.pendingApproval = null
        job.approval = null
        this.emit(true)
        resolve(allowed)
      }
      const onAbort = (): void => done(false)
      if (signal.aborted) return done(false)
      signal.addEventListener('abort', onAbort)
      this.pendingApproval = { id: approval.id, resolve: done }
      job.approval = approval
      this.emit(true)
    })
  }

  /** Langkah terakhir: AI menulis ringkasan hasil dan langkah berikutnya. */
  private summaryStep(supervisor: Supervisor): StepDef {
    return {
      id: 'ai-summary',
      label: t('{agent}: ringkasan hasil clone', { agent: CLI_LABEL[supervisor.agent] }),
      when: () => true,
      run: async (ctx) => {
        const text = await askAgent({
          agent: supervisor.agent,
          model: supervisor.model,
          system: SUMMARY_SYSTEM,
          prompt: summaryPrompt({
            source: ctx.job.source,
            target: ctx.job.target,
            targetAddress: ctx.target.host.address,
            steps: ctx.job.steps,
            planSummary: supervisor.runtime.plan.summary,
            domains: ctx.scan.domains
          }),
          signal: ctx.signal
        })
        ctx.step.detail = text.trim().slice(0, 3000)
        return 'done'
      }
    }
  }

  private notes(job: CloneJob, scan: CloneScan, address: string | null): string[] {
    const notes: string[] = []
    if (job.status === 'done' || job.status === 'failed') {
      notes.push(
        t(
          'Cek aplikasi di server baru lewat IP-nya dulu (atau edit file hosts di komputer Anda) sebelum memindahkan DNS.'
        )
      )
      if (scan.domains.length)
        notes.push(
          t(
            'Arahkan DNS {domains} ke IP {address}. Sertifikat SSL diperpanjang otomatis setelah DNS mengarah ke server baru.',
            {
              domains: `${scan.domains.slice(0, 8).join(', ')}${scan.domains.length > 8 ? t(', dan lainnya') : ''}`,
              address: address ?? t('server baru')
            }
          )
        )
      notes.push(
        t(
          'Server lama tidak diubah. Matikan atau hapus setelah server baru berjalan beberapa hari tanpa masalah.'
        )
      )
      notes.push(...scan.manual.filter((m) => !m.startsWith('Alamat IP')))
    }
    return notes
  }

  private async open(hostId: string): Promise<Side> {
    const host = await this.deps.connector.findHost(hostId)
    if (host.becomeMethod === 'su')
      throw new Error(
        t('{host} memakai su. Clone server butuh login root atau sudo.', { host: host.name })
      )
    // Password dulu: bila gagal dibaca, jangan sampai ada koneksi terbuka tanpa pemilik.
    const password = await this.deps.inventory.sudoPasswordFor(host.id)
    const client = await this.deps.connector.connect(host)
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

/** Grup tambahan user login di server lama (docker, adm, ...). */
async function sourceGroups(ctx: StepContext, name: string): Promise<string[]> {
  const result = await runRoot(ctx.source.client, userGroupsSource(name), ctx.source.password, {
    timeoutMs: 60_000,
    signal: ctx.signal
  })
  return result.stdout
    .split('\n')
    .map((g) => g.trim())
    .filter((g) => /^[a-z_][a-z0-9_.-]*$/i.test(g))
}

/**
 * Jalankan perintah usulan AI satu per satu di server baru (sebagai root). Perintah disaring
 * lagi tepat sebelum dijalankan. Gagal satu tidak menghentikan yang lain.
 */
async function runCommands(
  target: Side,
  commands: CloneAiCommand[],
  signal: AbortSignal,
  log: (text: string) => void,
  step: CloneStep
): Promise<CloneStepStatus> {
  let failed = 0
  for (const cmd of commands) {
    if (signal.aborted) throw new Error(t('Dibatalkan.'))
    log(`\n# ${cmd.title}\n$ ${cmd.command}\n`)
    const danger = dangerReason(cmd.command)
    if (danger) {
      failed++
      log(`${t('Ditolak: {reason}.', { reason: danger })}\n`)
      continue
    }
    const result = await runRoot(target.client, cmd.command, target.password, {
      timeoutMs: AI_COMMAND_TIMEOUT,
      signal,
      onOutput: (text) => log(hidden(text))
    })
    if (result.code !== 0) {
      failed++
      log(`${t('(gagal, kode {code})', { code: result.code })}\n`)
    }
  }
  step.detail = failed
    ? t('{ok} dari {total} perintah berhasil', {
        ok: commands.length - failed,
        total: commands.length
      })
    : t('{total} perintah berhasil', { total: commands.length })
  return failed ? 'warning' : 'done'
}

function commandsStep(id: string, label: string, commands: CloneAiCommand[]): StepDef {
  return {
    id,
    label,
    when: () => true,
    run: (ctx) => runCommands(ctx.target, commands, ctx.signal, ctx.log, ctx.step)
  }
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
        ctx.step.detail = t('{size} terkirim (terkompresi)', { size: formatBytes(bytes) })
        ctx.log('')
      }
    }
  )
  const status = tarStatus(result)
  ctx.step.detail =
    status === 'warning'
      ? t('{size} disalin, beberapa file berubah saat dibaca', { size: formatBytes(result.bytes) })
      : t('{size} disalin', { size: formatBytes(result.bytes) })
  const noise = tailLines(result.target.stderr, 6)
  if (noise) ctx.log(noise + '\n')
  return status
}

/** Salin image lokal yang dipakai project compose dan belum ada di server baru. */
async function copyLocalImages(ctx: StepContext, projects: string[]): Promise<number> {
  if (!projects.length) return 0
  const pick = (out: string): string[] =>
    out
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[\w./:@-]+$/.test(l) && !l.startsWith('@@'))
  const local = pick(await sh(ctx, 'source', projectImagesSource(projects), 120_000))
  if (!local.length) return 0
  const images = pick(await sh(ctx, 'target', missingImagesTarget(local), 1_800_000))
  if (!images.length) return 0
  ctx.log(`${t('Menyalin image buatan sendiri: {images}', { images: images.join(', ') })}\n`)
  const result = await pipeRoot(
    { client: ctx.source.client, command: imagesSaveSource(images), password: ctx.source.password },
    { client: ctx.target.client, command: IMAGES_LOAD_TARGET, password: ctx.target.password },
    {
      signal: ctx.signal,
      onBytes: (bytes) => {
        ctx.step.detail = `image: ${t('{size} terkirim (terkompresi)', { size: formatBytes(bytes) })}`
        ctx.log('')
      }
    }
  )
  ctx.log(tailLines(result.target.stdout + result.target.stderr, images.length + 4) + '\n')
  if (result.target.code !== 0) ctx.log(`${t('Sebagian image gagal dimuat di server baru.')}\n`)
  return images.length
}

const STEPS: StepDef[] = [
  {
    id: 'prepare',
    label: tk('Persiapan: koneksi, akses root, dan ruang disk'),
    when: () => true,
    run: async () => {}
  },
  {
    id: 'system',
    label: tk('Zona waktu dan swap'),
    when: has('system'),
    run: async (ctx) => {
      const out = await sh(
        ctx,
        'target',
        systemScript(ctx.details.timezone, ctx.details.swapBytes),
        600_000
      )
      // IPv6 mengikuti server lama: project yang membuat network IPv6 butuh IPv6 aktif.
      const source = await sh(ctx, 'source', IPV6_SOURCE, 60_000)
      if (/^@@ipv6on/m.test(source)) {
        const ipv6 = await sh(ctx, 'target', IPV6_ENABLE_TARGET, 600_000)
        if (/^@@reboot/m.test(ipv6)) {
          ctx.step.detail = t(
            'IPv6 dimatikan dari boot di server baru, padahal aktif di server lama. Sudah diaktifkan dan berlaku setelah server baru di-reboot: reboot setelah clone selesai, lalu Ulangi langkah Firewall (supaya aturan IPv6 ikut dibuat) dan langkah Docker bila ada project yang gagal.'
          )
          return 'warning'
        }
      }
      return outcome(out)
    }
  },
  {
    id: 'repos',
    label: tk('Repository APT tambahan'),
    when: has('repos'),
    run: (ctx) => copy(ctx, REPO_PATHS, [], { skipExisting: true })
  },
  {
    id: 'packages',
    label: tk('Pasang paket'),
    when: has('packages'),
    run: async (ctx) => {
      const out = await sh(ctx, 'target', packagesScript(ctx.details.packages))
      const skipped = [...out.matchAll(/^@@skip (\S+)/gm)].map((m) => m[1])
      const code = /@@code (\d+)/.exec(out)?.[1]
      ctx.step.detail =
        t('{n} paket dipasang', { n: ctx.details.packages.length - skipped.length }) +
        (skipped.length
          ? t(', {n} tidak tersedia di server baru: {list}', {
              n: skipped.length,
              list: skipped.slice(0, 10).join(', ')
            })
          : '')
      if (code && code !== '0')
        throw new Error(t('apt-get gagal (kode {code}). Lihat log.', { code }))
      return skipped.length ? 'warning' : 'done'
    }
  },
  {
    id: 'snaps',
    label: tk('Paket Snap'),
    when: has('snaps'),
    run: async (ctx) => outcome(await sh(ctx, 'target', snapsScript(ctx.details.snaps)))
  },
  {
    id: 'users',
    label: tk('User Linux, password, SSH key, dan sudoers'),
    when: has('users'),
    run: async (ctx) => {
      const result = await pipeRoot(
        { client: ctx.source.client, command: USERS_SOURCE, password: ctx.source.password },
        {
          client: ctx.target.client,
          command: usersTarget(ctx.target.host.user || 'root', ctx.source.host.user || 'root'),
          password: ctx.target.password
        },
        { signal: ctx.signal }
      )
      ctx.log(hidden(result.target.stdout + result.target.stderr))
      const created = (result.target.stdout.match(/ dibuat$/gm) ?? []).length
      const keys = (result.target.stdout.match(/^SSH key ditambahkan/gm) ?? []).length
      ctx.step.detail = t('{users} user dibuat, {keys} SSH key ditambahkan', {
        users: created,
        keys
      })
      return outcome(result.target.stdout)
    }
  },
  {
    id: 'configs',
    label: tk('Konfigurasi layanan (/etc)'),
    when: has('configs'),
    run: (ctx) => copy(ctx, configPaths(ctx.details), CONFIG_EXCLUDES)
  },
  {
    id: 'ssl',
    label: tk("Sertifikat SSL (Let's Encrypt)"),
    when: has('ssl'),
    run: (ctx) => copy(ctx, ['/etc/letsencrypt'], [])
  },
  {
    id: 'paths',
    label: tk('Folder aplikasi dan data'),
    when: (ctx) => [...ctx.selected].some((id) => id.startsWith('path:')),
    run: async (ctx) => {
      const paths = [...ctx.selected]
        .filter((id) => id.startsWith('path:'))
        .map((id) => id.slice(5))
      return copy(ctx, paths, [...HOME_EXCLUDES, ...(ctx.request.excludes ?? [])])
    }
  },
  {
    id: 'service-files',
    label: tk('File service, timer, dan cron job'),
    when: has('services'),
    run: (ctx) => copy(ctx, SERVICE_PATHS, SERVICE_EXCLUDES)
  },
  {
    id: 'login-map',
    label: tk('Alihkan milik user login server lama ke user login server baru'),
    when: (ctx) =>
      mapsLogin(ctx.logins) &&
      ([...ctx.selected].some((id) => id.startsWith('path:')) || ctx.selected.has('services')),
    run: async (ctx) => {
      const source = ctx.source.host.user
      const target = ctx.target.host.user
      const from = ctx.details.users.find((u) => u.name === source)
      if (!from) {
        ctx.step.detail = t('{user} bukan user biasa di server lama, tidak ada yang dialihkan', {
          user: source
        })
        return 'done'
      }
      const paths = [...ctx.selected]
        .filter((id) => id.startsWith('path:'))
        .map((id) => id.slice(5))
      const groups = await sourceGroups(ctx, source)
      const out = await sh(
        ctx,
        'target',
        loginMapScript(from, target, [...new Set([...paths, from.home])], groups),
        1_800_000
      )
      ctx.step.detail = t('Milik {from} (file, cron, service, PM2) sekarang milik {to}', {
        from: source,
        to: target
      })
      return outcome(out)
    }
  },
  {
    id: 'postgresql',
    label: tk('Database PostgreSQL (semua database, user, dan password)'),
    when: has('postgresql'),
    run: async (ctx) => {
      await sh(ctx, 'target', PG_PREPARE, 1_800_000)
      const result = await pipeRoot(
        { client: ctx.source.client, command: PG_SOURCE, password: ctx.source.password },
        { client: ctx.target.client, command: PG_TARGET, password: ctx.target.password },
        {
          signal: ctx.signal,
          onBytes: (b) => (
            (ctx.step.detail = t('{size} dump terkirim', { size: formatBytes(b) })),
            ctx.log('')
          )
        }
      )
      noDatabase(result.target.stdout)
      const errors = hidden(result.target.stdout).trim()
      if (errors) ctx.log(errors + '\n')
      if (result.source.code !== 0 && !result.bytes)
        throw new Error(
          `${t('pg_dumpall gagal di server lama.')}\n${tailLines(result.source.stderr, 6)}`
        )
      ctx.step.detail = errors
        ? t('{size} dump dipulihkan, {n} galat (lihat log)', {
            size: formatBytes(result.bytes),
            n: errors.split('\n').length
          })
        : t('{size} dump dipulihkan', { size: formatBytes(result.bytes) })
      return errors ? 'warning' : 'done'
    }
  },
  {
    id: 'mysql',
    label: tk('Database MySQL / MariaDB (database, user, dan hak akses)'),
    when: has('mysql'),
    run: async (ctx) => {
      await sh(ctx, 'target', MYSQL_PREPARE, 1_800_000)
      const result = await pipeRoot(
        { client: ctx.source.client, command: MYSQL_SOURCE, password: ctx.source.password },
        { client: ctx.target.client, command: MYSQL_TARGET, password: ctx.target.password },
        {
          signal: ctx.signal,
          onBytes: (b) => (
            (ctx.step.detail = t('{size} dump terkirim', { size: formatBytes(b) })),
            ctx.log('')
          )
        }
      )
      noDatabase(result.target.stdout)
      const errors = hidden(result.target.stdout).trim()
      if (errors) ctx.log(errors + '\n')
      ctx.step.detail = errors
        ? t('{size} dump dipulihkan, ada galat (lihat log)', { size: formatBytes(result.bytes) })
        : t('{size} dump dipulihkan', { size: formatBytes(result.bytes) })
      return errors ? 'warning' : 'done'
    }
  },
  {
    id: 'db-containers',
    label: tk('Database dari container ke database bawaan server baru'),
    when: (ctx) => ctx.selected.has('docker') && ctx.details.dbNative.length > 0,
    run: async (ctx) => {
      let warn = false
      const done: string[] = []
      const prepared = new Set<string>()
      for (const c of ctx.details.dbNative) {
        const label = DB_ENGINE_LABEL[c.engine]
        if (!prepared.has(c.engine)) {
          prepared.add(c.engine)
          await sh(ctx, 'target', c.engine === 'postgresql' ? PG_PREPARE : MYSQL_PREPARE, 1_800_000)
        }
        ctx.log(`\n${t('{container} → {engine} bawaan', { container: c.name, engine: label })}\n`)
        const result = await pipeRoot(
          {
            client: ctx.source.client,
            command: containerDumpSource(c),
            password: ctx.source.password
          },
          {
            client: ctx.target.client,
            command: c.engine === 'postgresql' ? PG_TARGET : MYSQL_TARGET,
            password: ctx.target.password
          },
          {
            signal: ctx.signal,
            onBytes: (b) => (
              (ctx.step.detail = `${c.name}: ${t('{size} dump terkirim', { size: formatBytes(b) })}`),
              ctx.log('')
            )
          }
        )
        noDatabase(result.target.stdout)
        if (!result.bytes || result.bytes < 100)
          throw new Error(
            `${t('Dump dari container {name} kosong atau gagal.', { name: c.name })}\n${tailLines(result.source.stderr, 6)}`
          )
        const errors = hidden(result.target.stdout).trim()
        if (errors) {
          warn = true
          ctx.log(errors + '\n')
        }
        done.push(`${c.name} (${formatBytes(result.bytes)})`)
      }
      ctx.step.detail = warn
        ? t('{list} dipulihkan ke database bawaan, ada galat (lihat log)', {
            list: done.join(', ')
          })
        : t('{list} dipulihkan ke database bawaan', { list: done.join(', ') })
      return warn ? 'warning' : 'done'
    }
  },
  {
    id: 'docker',
    label: tk('Docker: volume dan project compose'),
    when: has('docker'),
    run: async (ctx) => {
      // Project yang semua containernya database yang dipindah ke bawaan tidak perlu dijalankan.
      const moved = new Set(ctx.details.dbNative.map((c) => c.name))
      const movedProjects = new Set(
        ctx.details.dbNative
          .filter((c) => c.project && c.neighbors.every((n) => moved.has(n)))
          .map((c) => c.project!)
      )
      const projects = ctx.details.composeProjects.filter((p) => !movedProjects.has(p.name))
      const volumes = ctx.details.volumes
      if (!volumes.length && !projects.length) {
        ctx.step.detail = t(
          'Tidak ada container yang perlu dijalankan di server baru, jadi Docker tidak dipasang.'
        )
        ctx.log(
          movedProjects.size
            ? `${t('Project {list} hanya berisi database yang sudah dipindah ke database bawaan.', { list: [...movedProjects].join(', ') })}\n`
            : `${t('Tidak ada volume atau project compose yang dipilih.')}\n`
        )
        return 'done'
      }
      await sh(ctx, 'target', DOCKER_INSTALL, 1_800_000)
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
            ? `${t('Container di server lama dihentikan sebentar selama volume disalin, lalu dinyalakan lagi.')}\n`
            : `${t('Volume disalin sambil container tetap berjalan.')}\n`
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
      const extra = projects
        .map((p) => p.dir)
        .filter((dir) => !copied.some((c) => dir === c || dir.startsWith(c + '/')))
      if (extra.length)
        await copy(ctx, [...new Set(extra)], [...HOME_EXCLUDES, ...(ctx.request.excludes ?? [])])
      // Langkah login-map sudah lewat: folder project yang baru disalin di sini dan grup docker
      // (baru ada setelah Docker terpasang) dialihkan ke user login server baru di sini.
      if (
        mapsLogin({
          source: ctx.source.host.user || 'root',
          target: ctx.target.host.user || 'root'
        })
      ) {
        const from = ctx.details.users.find((u) => u.name === ctx.source.host.user)
        const groups = (await sourceGroups(ctx, ctx.source.host.user)).filter((g) => g === 'docker')
        const script = [
          from && extra.length
            ? loginFilesScript(from, ctx.target.host.user, [...new Set(extra)])
            : '',
          loginGroupsScript(ctx.target.host.user, groups)
        ]
          .filter(Boolean)
          .join('\n')
        if (script) await sh(ctx, 'target', script, 1_800_000)
      }
      // Database bawaan server baru yang memakai port container database: yang kosong dimatikan.
      const clashes = ctx.details.dbDocker.flatMap((c) => {
        const native = nativeDb(ctx.targetInfo, c.engine)
        return native && c.ports.includes(native.port)
          ? [
              {
                container: c.name,
                engine: c.engine,
                port: native.port,
                // Kosong juga berarti tidak sedang diisi clone ini (database native server lama atau
                // container lain yang dipindah ke bawaan).
                empty:
                  native.databases === 0 &&
                  !ctx.selected.has(c.engine) &&
                  !ctx.details.dbNative.some((n) => n.engine === c.engine)
              }
            ]
          : []
      })
      if (clashes.length) {
        const freed = await sh(ctx, 'target', freeDbPortsScript(clashes), 120_000)
        if (/^@@skip/m.test(freed)) status = 'warning'
      }
      const skip: Record<string, string[]> = {}
      for (const c of ctx.details.dbNative)
        if (c.project && c.service) (skip[c.project] ??= []).push(c.service)
      // Network eksternal yang dipakai project (dibuat manual di server lama) dibuat dulu.
      const networks = (await sh(ctx, 'source', NETWORKS_SOURCE, 120_000))
        .split('\n')
        .filter((l) => /^[\w.-]+\|/.test(l))
        .map((l) => {
          const [name, driver, subnet, gateway] = l.trim().split('|')
          return { name, driver, subnet: subnet ?? '', gateway: gateway ?? '' }
        })
      let netFail: string[] = []
      if (networks.length) {
        const made = await sh(ctx, 'target', networksTarget(networks), 120_000)
        netFail = [...made.matchAll(/^@@fail (.+)$/gm)].map((m) => m[1])
      }
      // Project yang semua containernya berhenti di server lama tidak dinyalakan di server baru.
      const stopped = projects.filter((p) => p.running === false)
      const up = projects.filter((p) => p.running !== false)
      // Image yang tidak bisa di-pull di server baru (buatan sendiri) disalin dari server lama.
      const images = await copyLocalImages(
        ctx,
        up.map((p) => p.name)
      )
      if (stopped.length)
        ctx.log(
          `${t('Tidak dinyalakan karena berhenti di server lama: {list}', { list: stopped.map((p) => p.name).join(', ') })}\n`
        )
      const out = await sh(ctx, 'target', composeUpScript(up, skip))
      let failed = [...out.matchAll(/^@@project (\S+) ([1-9]\d*)/gm)].map((m) => m[1])
      let ipv6 = /Cannot read IPv6 setup/.test(out)
      // Project yang memakai network project lain bisa gagal hanya karena urutan; coba sekali lagi.
      if (failed.length) {
        ctx.log(`${t('Mencoba lagi: {list}', { list: failed.join(', ') })}\n`)
        const again = await sh(
          ctx,
          'target',
          composeUpScript(
            up.filter((p) => failed.includes(p.name)),
            skip
          )
        )
        failed = [...again.matchAll(/^@@project (\S+) ([1-9]\d*)/gm)].map((m) => m[1])
        ipv6 = /Cannot read IPv6 setup/.test(again)
      }
      const missing = [...out.matchAll(/^@@missing (\S+)/gm)].map((m) => m[1])
      const noCompose = /^@@nocompose/m.test(out)
      ctx.step.detail = [
        `${t('{volumes} volume, {projects} project berjalan', { volumes: volumes.length, projects: up.length - failed.length - missing.length })}${failed.length ? t(', gagal: {list}', { list: failed.join(', ') }) : ''}${missing.length ? t(', foldernya tidak ada: {list}', { list: missing.join(', ') }) : ''}`,
        stopped.length
          ? t('{n} project tidak dinyalakan karena berhenti di server lama ({list})', {
              n: stopped.length,
              list: stopped.map((p) => p.name).join(', ')
            })
          : '',
        images ? t('{n} image buatan sendiri disalin', { n: images }) : '',
        netFail.length ? `Network: ${netFail.join('; ')}` : '',
        ipv6
          ? t(
              'IPv6 dimatikan di kernel server baru (ipv6.disable=1), padahal ada project yang membuat network IPv6. Hapus ipv6.disable=1 dari GRUB lalu reboot, atau matikan enable_ipv6 di file compose project itu'
            )
          : '',
        noCompose ? t('docker compose tidak terpasang di server baru') : ''
      ]
        .filter(Boolean)
        .join('. ')
      return failed.length || missing.length || noCompose || netFail.length ? 'warning' : status
    }
  },
  {
    id: 'services',
    label: tk('Aktifkan dan nyalakan service'),
    when: (ctx) => ctx.selected.has('services') || ctx.selected.has('configs'),
    run: async (ctx) => {
      const out = await sh(ctx, 'target', servicesScript(ctx.details.enabled), 1_800_000)
      const failed = [...out.matchAll(/^@@fail (\S+)/gm)].map((m) => m[1])
      const active = (out.match(/ (aktif( \(init\.d\))?|selesai \(sekali jalan\))$/gm) ?? []).length
      const init = /^@@nosystemd (.+)$/m.exec(out)?.[1]?.trim()
      const result = `${t('{n} service aktif', { n: active })}${failed.length ? t(', gagal: {list}', { list: failed.join(', ') }) : ''}`
      ctx.step.detail = init
        ? t(
            'systemctl tidak bisa dipakai di server baru (PID 1: {init}). {result}, lewat /etc/init.d.',
            { init, result }
          )
        : result
      if (init) return 'warning'
      return outcome(out)
    }
  },
  {
    id: 'pm2',
    label: tk('Pulihkan proses PM2'),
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
    label: tk('Aturan firewall (UFW)'),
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
    label: tk('Pemeriksaan akhir'),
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
      const noSystemd = b.has('nosystemd')
      const failed = (b.get('failed') ?? []).filter((u) => !(a.get('failed') ?? []).includes(u))
      const targetPorts = new Set(b.get('ports') ?? [])
      // Port SSH masing-masing server memang boleh berbeda.
      const sshPorts = new Set(['22', String(ctx.source.host.port ?? 22)])
      const missing = (a.get('ports') ?? []).filter((p) => !targetPorts.has(p) && !sshPorts.has(p))
      const lines = [
        noSystemd
          ? t(
              'Status service tidak bisa diperiksa karena systemd tidak berjalan di server baru; lihat langkah "Aktifkan dan nyalakan service".'
            )
          : failed.length
            ? t('Service gagal di server baru: {list}', { list: failed.join(', ') })
            : t('Tidak ada service yang gagal.'),
        missing.length
          ? t('Port yang terbuka di server lama tapi belum di server baru: {list}', {
              list: missing.join(', ')
            })
          : t('Semua port yang didengarkan server lama juga didengarkan server baru.')
      ]
      ctx.log(lines.join('\n') + '\n')
      ctx.step.detail = lines.join(' ')
      return failed.length || missing.length || noSystemd ? 'warning' : 'done'
    }
  }
]
