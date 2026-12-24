import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { maskSecrets } from '@shared/env-vars'
import { toMessage } from '@shared/errors'
import { ALL_HOSTS, limitFor } from '@shared/host-pattern'
import { IpcChannels } from '@shared/ipc'
import type { Host, PlaybookFile, RunRequest, RunSummary } from '@shared/types'
import { PLAYBOOK_FILENAME } from '@shared/validation'
import type { Executor, JobFile, PlaybookJob } from '../ansible/executor'
import { renderInventoryIni } from '../ansible/inventory-ini'
import { RunOutputParser } from '../ansible/run-output'
import { readPrivateKey } from '../ssh/key-files'
import type { ExecutorFactory } from '../ansible/executor-factory'
import type { EventBus } from '../app/event-bus'
import type { JsonStore } from '../storage/json-store'
import type { HostKeyVerifier } from '../ssh/known-hosts'
import type { EnvironmentService } from './environment.service'
import type { InventoryService } from './inventory.service'
import type { PlaybookService } from './playbook.service'
import type { SettingsService } from './settings.service'
import { t } from '../app/locale'

export interface RunData {
  runs: RunSummary[]
}

export const emptyRuns = (): RunData => ({ runs: [] })

const MAX_HISTORY = 200
const RUN_ID = /^[0-9a-f-]{36}$/

export interface StartOptions {
  /** File tambahan yang diunggah ke folder run, misalnya file vars berisi rahasia. */
  files?: JobFile[]
  /** Nama yang ditampilkan di riwayat, misalnya perintah yang dijalankan. */
  label?: string
  /**
   * Pola `hosts` tiap play. Bila diisi, `limit` dihitung dari sini: hanya server aktif yang
   * dicakup pola itu yang dihubungi.
   */
  patterns?: string[]
}

/** Tag `[id-node]` di awal nama play hasil kompilasi workflow. */
const WORKFLOW_PLAY = /^\[[\w-]+\]/

/** Pola `hosts` dari playbook hasil kompilasi workflow; `undefined` untuk playbook lain. */
function workflowHosts(content: string): string[] | undefined {
  try {
    const plays = parse(content) as { name?: unknown; hosts?: unknown }[]
    if (!plays.length || !plays.every((play) => WORKFLOW_PLAY.test(String(play.name))))
      return undefined
    return plays.map((play) => String(play.hosts ?? ALL_HOSTS))
  } catch {
    return undefined
  }
}

export interface RunServiceDeps {
  store: JsonStore<RunData>
  logsDir: string
  inventory: InventoryService
  playbooks: PlaybookService
  settings: SettingsService
  executors: ExecutorFactory
  events: EventBus
  knownHosts: HostKeyVerifier
  /** Variabel dan rahasia environment yang bisa dipilih saat run. */
  environments?: EnvironmentService
}

function normalizeRequest(request: RunRequest): RunRequest {
  if (!PLAYBOOK_FILENAME.test(request.playbook ?? ''))
    throw new Error(t('Pilih playbook yang valid.'))
  return {
    playbook: request.playbook,
    limit: request.limit?.trim() ?? '',
    checkMode: Boolean(request.checkMode),
    verbosity: Math.max(0, Math.min(4, Math.trunc(Number(request.verbosity) || 0))),
    extraVars: request.extraVars?.trim() ?? '',
    environment: request.environment?.trim() || undefined
  }
}

/** Menjalankan playbook, mengalirkan output ke renderer, dan menyimpan riwayat serta log. */
export class RunService {
  private readonly active = new Map<string, AbortController>()
  /** Janji selesai untuk run yang sedang berjalan di sesi ini. */
  private readonly finished = new Map<string, Promise<RunSummary>>()

  constructor(private readonly deps: RunServiceDeps) {}

  async list(): Promise<RunSummary[]> {
    return (await this.deps.store.read()).runs
  }

  async log(id: string): Promise<string> {
    try {
      return await readFile(this.logPath(id), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''
      throw error
    }
  }

  /** Jalankan playbook yang tersimpan di workspace. */
  async start(input: RunRequest): Promise<RunSummary> {
    const request = normalizeRequest(input)
    return this.launch(await this.deps.playbooks.read(request.playbook), request)
  }

  /** Jalankan playbook yang dibuat di memori, misalnya hasil katalog provisioning. */
  async startWithPlaybook(
    playbook: PlaybookFile,
    input: RunRequest,
    options: StartOptions = {}
  ): Promise<RunSummary> {
    return this.launch(playbook, normalizeRequest({ ...input, playbook: playbook.name }), options)
  }

  /** Tunggu sampai run selesai. Run yang sudah selesai langsung dikembalikan dari riwayat. */
  async waitFor(id: string): Promise<RunSummary> {
    const pending = this.finished.get(id)
    if (pending) return pending
    const run = (await this.deps.store.read()).runs.find((r) => r.id === id)
    if (!run) throw new Error(t('Run tidak ditemukan.'))
    return run
  }

  /** `--limit` untuk pola-pola play, memakai server yang aktif saat ini. */
  private async limitOf(patterns: string[]): Promise<string> {
    const limit = limitFor(patterns, await this.deps.inventory.snapshot())
    if (limit === null)
      throw new Error(
        t('Tidak ada server aktif yang cocok dengan {target}.', { target: patterns.join(', ') })
      )
    return limit
  }

  private async launch(
    playbook: PlaybookFile,
    input: RunRequest,
    options: StartOptions = {}
  ): Promise<RunSummary> {
    await this.deps.executors.ensureReady()
    const request = options.patterns
      ? { ...input, limit: await this.limitOf(options.patterns) }
      : input
    const off = await this.deps.inventory.disabledHostNames()
    const named = (request.limit ?? '')
      .split(/[,:]/)
      .map((name) => name.trim().replace(/^[!&]/, ''))
      .filter((name) => off.includes(name))
    if (named.length) {
      throw new Error(
        t('Host {name} sedang nonaktif. Aktifkan dulu di Inventory.', { name: named.join(', ') })
      )
    }
    const environment = request.environment
      ? await this.resolveEnvironment(request.environment)
      : null
    const [snapshot, settings, executor] = await Promise.all([
      this.deps.inventory.snapshot(),
      this.deps.settings.getSettings(),
      this.deps.executors.create()
    ])

    const { keys, warnings } = await this.loadHostKeys(snapshot.hosts)
    const { files: hostVars, sshpass } = await this.hostVarFiles(snapshot.hosts)
    // Fingerprint yang sudah dipercaya Seasible ikut dibawa, supaya control node tidak menolak
    // host yang sudah dikenal ("Host key verification failed").
    const knownHosts = settings.ansible.hostKeyChecking
      ? await this.deps.knownHosts.knownHostsFor(snapshot.hosts)
      : ''
    const knownHostsFile: JobFile[] = knownHosts
      ? [{ path: 'known_hosts', content: knownHosts }]
      : []

    const ssh = settings.ssh
    const rerunnable = !options.files?.length
    const run: RunSummary = {
      id: randomUUID(),
      playbook: request.playbook,
      label: options.label,
      limit: request.limit,
      checkMode: request.checkMode,
      executor: executor.kind,
      controlNode:
        executor.kind === 'ssh' ? `${ssh.username}@${ssh.host}:${ssh.port || 22}` : undefined,
      verbosity: request.verbosity,
      extraVars: request.extraVars,
      ...(environment ? { environmentId: environment.id, environmentName: environment.name } : {}),
      rerunnable,
      status: 'running',
      exitCode: null,
      startedAt: new Date().toISOString(),
      finishedAt: null
    }

    await this.save(run)
    if (rerunnable) {
      // Salinan playbook untuk "Jalankan ulang", termasuk playbook hasil Paket & Firewall atau Workflow.
      await mkdir(this.deps.logsDir, { recursive: true }).catch(() => undefined)
      await writeFile(this.playbookPath(run.id), playbook.content, 'utf8').catch(() => undefined)
    }
    this.deps.events.emit(IpcChannels.runs.status, run)

    const done = this.execute(run, executor, warnings, environment?.secrets ?? [], {
      runId: run.id,
      inventory: (workDir) =>
        renderInventoryIni(
          snapshot,
          (host) => {
            const key = host.privateKeyPath ? keys.get(host.privateKeyPath) : undefined
            return key ? `${workDir}/${key.path}` : undefined
          },
          knownHosts
            ? {
                // File run dulu, lalu known_hosts milik user di control node.
                ansible_ssh_common_args: `-o UserKnownHostsFile="${workDir}/known_hosts ~/.ssh/known_hosts"`
              }
            : {}
        ),
      files: [
        ...keys.values(),
        ...hostVars,
        ...knownHostsFile,
        ...(environment ? [environment.file] : []),
        ...(options.files ?? [])
      ],
      playbook,
      request,
      ansible: settings.ansible,
      snapshot,
      needsSshpass: sshpass
    })
    this.finished.set(run.id, done)
    void done.finally(() => this.finished.delete(run.id))

    return run
  }

  async cancel(id: string): Promise<void> {
    const controller = this.active.get(id)
    if (!controller) throw new Error(t('Run ini sudah tidak berjalan.'))
    controller.abort()
  }

  cancelAll(): void {
    for (const controller of this.active.values()) controller.abort()
  }

  /**
   * Jalankan ulang run lama dengan playbook dan opsi yang sama. Memakai salinan playbook
   * yang disimpan saat run dimulai; run lama tanpa salinan memakai playbook workspace bernama sama.
   */
  async rerun(id: string): Promise<RunSummary> {
    const run = (await this.deps.store.read()).runs.find((r) => r.id === id)
    if (!run) throw new Error(t('Run tidak ditemukan.'))
    if (run.rerunnable === false) {
      throw new Error(
        t(
          'Run ini membawa data rahasia sementara (misalnya password database) yang tidak disimpan, jadi tidak bisa diulang dari sini. Ulangi dari halaman asalnya.'
        )
      )
    }

    const content = await readFile(this.playbookPath(id), 'utf8').catch(() => null)
    const playbook =
      content !== null
        ? { name: run.playbook, content }
        : await this.deps.playbooks.read(run.playbook).catch(() => {
            throw new Error(
              t('Playbook {name} tidak ada lagi di workspace, jadi run ini tidak bisa diulang.', {
                name: run.playbook
              })
            )
          })

    return this.launch(
      playbook,
      normalizeRequest({
        playbook: run.playbook,
        limit: run.limit,
        checkMode: run.checkMode,
        verbosity: run.verbosity ?? 0,
        extraVars: run.extraVars ?? '',
        environment: run.environmentId
      }),
      {
        label: run.label,
        // Riwayat workflow dari versi lama tidak menyimpan servernya; ambil dari playbook-nya.
        ...(run.limit ? {} : { patterns: workflowHosts(playbook.content) })
      }
    )
  }

  /** Hapus satu run dari riwayat beserta log dan salinan playbook-nya. */
  async remove(id: string): Promise<void> {
    if (this.active.has(id))
      throw new Error(t('Run masih berjalan. Batalkan dulu sebelum menghapus.'))
    await this.deps.store.update((data) => {
      data.runs = data.runs.filter((r) => r.id !== id)
    })
    await this.removeFiles([id])
  }

  /** Hapus semua run yang sudah selesai. Run yang masih berjalan tetap disimpan. */
  async clear(): Promise<void> {
    let removed: string[] = []
    await this.deps.store.update((data) => {
      removed = data.runs.filter((r) => !this.active.has(r.id)).map((r) => r.id)
      data.runs = data.runs.filter((r) => this.active.has(r.id))
    })
    await this.removeFiles(removed)
  }

  /** Run yang masih "running" saat aplikasi dibuka berarti terputus di sesi sebelumnya. */
  async recoverInterrupted(): Promise<void> {
    const { runs } = await this.deps.store.read()
    if (!runs.some((r) => r.status === 'running')) return

    await this.deps.store.update((data) => {
      data.runs = data.runs.map((r) =>
        r.status === 'running'
          ? {
              ...r,
              status: 'failed',
              error: t('Aplikasi ditutup saat run masih berjalan.'),
              finishedAt: r.finishedAt ?? new Date().toISOString()
            }
          : r
      )
    })
  }

  private async execute(
    run: RunSummary,
    executor: Executor,
    /** Peringatan persiapan (misalnya key yang tidak bisa dibuka), dicetak di awal log. */
    warnings: string[],
    /** Nilai rahasia environment: disensor sebelum ditulis ke log atau dikirim ke tampilan. */
    secrets: string[],
    job: PlaybookJob
  ): Promise<RunSummary> {
    const controller = new AbortController()
    this.active.set(run.id, controller)

    await mkdir(this.deps.logsDir, { recursive: true }).catch(() => undefined)
    const log = createWriteStream(this.logPath(run.id), { flags: 'a' })
    log.on('error', () => undefined)

    const parser = new RunOutputParser()
    const emit = (raw: string): void => {
      const chunk = maskSecrets(raw, secrets)
      log.write(chunk)
      parser.feed(chunk)
      this.deps.events.emit(IpcChannels.runs.output, { runId: run.id, chunk })
    }

    for (const warning of warnings) emit(`\u001b[33m[seasible] ${warning}\u001b[0m\r\n`)

    let result: RunSummary
    try {
      const exitCode = await executor.runPlaybook(job, emit, controller.signal)
      const status = controller.signal.aborted ? 'cancelled' : exitCode === 0 ? 'success' : 'failed'
      result = { ...run, status, exitCode }
    } catch (error) {
      const message = toMessage(error)
      emit(`\r\n\u001b[31m[seasible] ${message}\u001b[0m\r\n`)
      result = {
        ...run,
        status: controller.signal.aborted ? 'cancelled' : 'failed',
        error: message
      }
    } finally {
      this.active.delete(run.id)
      await new Promise<void>((resolve) => log.end(resolve))
    }

    const hosts = parser.result()
    if (hosts.length) result.hosts = hosts
    const access = parser.access()
    if (access.length) result.access = access
    result.finishedAt = new Date().toISOString()
    await this.save(result).catch(() => undefined)
    this.deps.events.emit(IpcChannels.runs.status, result)
    return result
  }

  /**
   * Baca private key dari komputer ini untuk host yang memakainya. Satu file per path unik;
   * key berpassphrase dibuka dengan passphrase dari host mana pun yang memakai key itu.
   * Key yang gagal dibuka dilewati dengan peringatan: hanya host pemakainya yang gagal login,
   * run ke host lain tetap jalan.
   */
  private async loadHostKeys(
    hosts: Host[]
  ): Promise<{ keys: Map<string, JobFile>; warnings: string[] }> {
    const users = new Map<string, Host[]>()
    for (const host of hosts) {
      if (!host.privateKeyPath) continue
      users.set(host.privateKeyPath, [...(users.get(host.privateKeyPath) ?? []), host])
    }

    const keys = new Map<string, JobFile>()
    const warnings: string[] = []
    for (const [localPath, owners] of users) {
      let passphrase: string | null = null
      for (const host of owners.filter((h) => h.hasPassphrase)) {
        passphrase = await this.deps.inventory.passphraseFor(host.id)
        if (passphrase) break
      }
      try {
        keys.set(localPath, {
          path: `keys/key-${keys.size + 1}`,
          content: await readPrivateKey(localPath, passphrase)
        })
      } catch (error) {
        // Host dengan password cadangan tetap bisa login, jadi tidak perlu diperingatkan.
        const stuck = owners.filter((h) => !(h.authMethod === 'both' && h.hasPassword))
        if (!stuck.length) continue
        const names = stuck.map((h) => h.name).join(', ')
        warnings.push(
          t(
            'Key untuk {names} tidak bisa dibuka: {error} Host tersebut akan gagal login di run ini; host lain tetap dijalankan.',
            { names, error: toMessage(error) }
          )
        )
      }
    }
    return { keys, warnings }
  }

  /**
   * File host_vars berisi password login SSH, password root/sudo, dan cara menjadi root,
   * diunggah dengan izin 600 lalu dihapus bersama folder run. Ansible otomatis membaca folder
   * host_vars di samping file inventory. Tag `!unsafe` mencegah Ansible menganggap `{{` di dalam
   * password sebagai template.
   */
  private async hostVarFiles(hosts: Host[]): Promise<{ files: JobFile[]; sshpass: boolean }> {
    const files: JobFile[] = []
    let sshpass = false
    for (const host of hosts) {
      const su = host.becomeMethod === 'su'
      const login =
        host.authMethod === 'password' || host.authMethod === 'both'
          ? host.hasPassword
            ? await this.deps.inventory.passwordFor(host.id)
            : null
          : null
      const sudo = host.hasSudoPassword ? await this.deps.inventory.sudoPasswordFor(host.id) : null
      if (login) sshpass = true
      const lines = [
        ...(login ? [`ansible_password: !unsafe ${JSON.stringify(login)}`] : []),
        ...(su ? ['ansible_become_method: su', 'ansible_become_user: root'] : []),
        ...(sudo ? [`ansible_become_password: !unsafe ${JSON.stringify(sudo)}`] : [])
      ]
      if (lines.length)
        files.push({ path: `host_vars/${host.name}.yml`, content: `${lines.join('\n')}\n` })
    }
    return { files, sshpass }
  }

  /** Sisipkan atau perbarui satu run, lalu buang riwayat lama beserta log-nya. */
  /** Siapkan environment untuk run; gagal lebih awal bila ada rahasia yang belum diisi. */
  private async resolveEnvironment(id: string): Promise<{
    id: string
    name: string
    file: JobFile
    secrets: string[]
  }> {
    if (!this.deps.environments) throw new Error(t('Environment tidak tersedia.'))
    const env = await this.deps.environments.resolve(id)
    if (env.missing.length) {
      throw new Error(
        t(
          'Rahasia {names} di environment "{env}" belum diisi. Isi dulu lewat tombol Environment di halaman Playbooks.',
          { names: env.missing.join(', '), env: env.name }
        )
      )
    }
    return env
  }

  private async save(run: RunSummary): Promise<void> {
    let removed: RunSummary[] = []

    await this.deps.store.update((data) => {
      const exists = data.runs.some((r) => r.id === run.id)
      const runs = exists ? data.runs.map((r) => (r.id === run.id ? run : r)) : [run, ...data.runs]
      removed = runs.slice(MAX_HISTORY)
      data.runs = runs.slice(0, MAX_HISTORY)
    })

    await this.removeFiles(removed.map((r) => r.id))
  }

  private async removeFiles(ids: string[]): Promise<void> {
    await Promise.all(
      ids.flatMap((id) => [
        unlink(this.logPath(id)).catch(() => undefined),
        unlink(this.playbookPath(id)).catch(() => undefined)
      ])
    )
  }

  private logPath(id: string): string {
    if (!RUN_ID.test(id)) throw new Error(t('ID run tidak valid.'))
    return join(this.deps.logsDir, `${id}.log`)
  }

  /** Salinan playbook yang dijalankan, untuk "Jalankan ulang". */
  private playbookPath(id: string): string {
    if (!RUN_ID.test(id)) throw new Error(t('ID run tidak valid.'))
    return join(this.deps.logsDir, `${id}.playbook.yml`)
  }
}
