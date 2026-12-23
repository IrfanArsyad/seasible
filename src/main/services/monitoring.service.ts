import type { Client } from 'ssh2'
import { toMessage } from '@shared/errors'
import type {
  ContainerAction,
  DiskAnalysis,
  DiskBrowse,
  DiskCleanup,
  Host,
  HostInspect,
  HostMetrics,
  InspectSection,
  ServiceAction,
  ServiceActionResult,
  SudoAccess
} from '@shared/types'
import {
  collectScript,
  cpuPercent,
  parseSample,
  type CpuCounters,
  type NetCounters
} from '../monitoring/collect'
import {
  CONTAINER_ID,
  SAFE_PATH,
  containerScript,
  inspectScript,
  killScript,
  parseInspect
} from '../monitoring/inspect'
import { diagnoseScript, parseDiagnosis, PROTECTED_UNITS } from '../monitoring/diagnose'
import {
  analyzeScript,
  browseScript,
  CLEANUPS,
  cleanupScript,
  parseAnalysis,
  parseBrowse
} from '../monitoring/disk'
import { execScript } from '../ssh/connect'
import type { HostConnector } from '../ssh/host-connector'
import { issueOf, SshNetworkError } from '../ssh/issue'
import type { HostKeyVerifier } from '../ssh/known-hosts'
import type { InventoryService } from './inventory.service'
import { t } from '../app/locale'

/**
 * Koneksi ditutup bila tidak ada yang meminta data selama ini. Harus lebih lama dari pilihan
 * refresh terlama (tiap menit), kalau tidak setiap refresh membuka koneksi baru ke semua server.
 */
const IDLE_MS = 90_000
/** Setelah halaman yang memantau ditinggalkan, cukup selama ini untuk sekadar pindah halaman. */
const RELEASE_MS = 30_000
const CONNECT_TIMEOUT_MS = 15_000
const COLLECT_TIMEOUT_MS = 15_000
const ACTION_TIMEOUT_MS = 60_000
/** Nama unit systemd yang aman dipakai di skrip tanpa quoting tambahan. */
const UNIT = /^[A-Za-z0-9@._:-]{1,200}$/
const MAX_ACTION_OUTPUT = 12_000
const INSPECT_TIMEOUT_MS = 45_000
const SECTIONS: InspectSection[] = [
  'processes',
  'services',
  'network',
  'storage',
  'logs',
  'security',
  'docker'
]
const SERVICE_ACTIONS: ServiceAction[] = [
  'logs',
  'restart',
  'reset',
  'start',
  'stop',
  'disable',
  'diagnose'
]
/** Aksi yang hanya membaca; tetap dicoba tanpa root. */
const READ_ONLY_ACTIONS: ServiceAction[] = ['logs', 'diagnose']
const CONTAINER_ACTIONS: ContainerAction[] = ['logs', 'restart', 'stop', 'start']

const clip = (output: string): string =>
  output.length > MAX_ACTION_OUTPUT ? `...(dipotong)\n${output.slice(-MAX_ACTION_OUTPUT)}` : output
const NO_ROOT = /@@root 0/
const BAD_PASSWORD = /incorrect password|sorry, try again|authentication failed/i

/** Path untuk analisa disk: absolut, tanpa karakter aneh dan tanpa "..". */
function safeDiskPath(path: string): string {
  const clean = String(path ?? '').replace(/\/+$/, '') || '/'
  if (!SAFE_PATH.test(clean) || clean.split('/').includes('..'))
    throw new Error(t('Path tidak valid.'))
  return clean
}

function formatSize(kb: number): string {
  if (kb >= 1024 * 1024) return `${(kb / 1024 / 1024).toFixed(1)} GB`
  if (kb >= 1024) return `${Math.round(kb / 1024)} MB`
  return `${kb} KB`
}

const quote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/**
 * Skrip aksi service. `$S` berisi cara naik ke root: kosong bila sudah root, `sudo -n` bila
 * NOPASSWD, atau `sudo -S` dengan password tersimpan. Password tidak pernah muncul di argumen
 * proses karena `printf` adalah builtin shell.
 */
export function serviceScript(
  unit: string,
  action: ServiceAction,
  sudoPassword: string | null
): string {
  const pw = sudoPassword ? `PW=${quote(sudoPassword)}` : 'PW='
  const root = [
    pw,
    'if [ "$(id -u)" = 0 ]; then run() { "$@"; }',
    'elif command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then run() { sudo -n "$@"; }',
    'elif [ -n "$PW" ]; then run() { printf \'%s\\n\' "$PW" | sudo -S -p \'\' "$@"; }',
    'else run() { echo "@@noroot"; return 1; }; fi'
  ].join('\n')
  const u = `'${unit}'`
  const status = `systemctl status ${u} --no-pager -l -n 25 2>&1`
  switch (action) {
    case 'logs':
      // Tanpa root tetap dicoba: user di group adm/systemd-journal boleh membaca journal.
      return `${root}\nif run true >/dev/null 2>&1; then run journalctl -u ${u} -n 80 --no-pager -o short-iso 2>&1 || ${status}\nelse journalctl -u ${u} -n 80 --no-pager -o short-iso 2>&1 | grep -q . && journalctl -u ${u} -n 80 --no-pager -o short-iso 2>&1 || ${status}; fi`
    case 'restart':
    case 'start':
    case 'stop':
      return `${root}\nrun systemctl ${action} ${u} 2>&1; code=$?; sleep 2\necho "@@active $(systemctl is-active ${u} 2>/dev/null)"\n${status}\nexit $code`
    case 'reset':
      return `${root}\nrun systemctl reset-failed ${u} 2>&1; echo "@@code $?"`
    case 'disable':
      return `${root}\nrun systemctl disable --now ${u} 2>&1; echo "@@code $?"`
    case 'diagnose':
      return diagnoseScript(unit, root)
  }
}

interface Connection {
  client: Client
  /** Berubah bila alamat, user, atau key host diedit, sehingga koneksi dibuat ulang. */
  signature: string
  cpu?: CpuCounters
  net?: NetCounters
  at?: number
  /** Hasil cek sudo pada pengambilan pertama koneksi ini. */
  sudo?: SudoAccess
  /** Ulangi cek pertama, karena akses sudo bisa diubah pengguna selama halaman ditinggalkan. */
  recheck?: boolean
}

interface MonitoringDeps {
  inventory: InventoryService
  connector: HostConnector
  verifier: HostKeyVerifier
}

const signatureOf = (host: Host): string =>
  JSON.stringify([
    host.address,
    host.port,
    host.user,
    host.privateKeyPath,
    host.hasPassphrase,
    host.authMethod,
    host.hasPassword
  ])

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SshNetworkError(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/**
 * Mengambil kondisi host langsung lewat SSH dari komputer ini, tanpa Ansible dan tanpa
 * control node. Hanya membaca /proc dan perintah standar, tidak mengubah apa pun di server.
 */
export class MonitoringService {
  private readonly connections = new Map<string, Connection>()
  private readonly pending = new Map<string, Promise<Connection>>()
  private readonly running = new Map<string, Promise<HostMetrics>>()
  private idleTimer: NodeJS.Timeout | null = null
  /** Aksi yang sedang berjalan. Pembersihan disk bisa sampai 10 menit dan tidak boleh diputus. */
  private busy = 0

  constructor(private readonly deps: MonitoringDeps) {}

  async snapshot(hostIds: string[]): Promise<HostMetrics[]> {
    this.touch()
    const wanted = new Set(hostIds)
    const active = (await this.deps.inventory.listHosts()).filter((h) => !h.disabled)
    const hosts = active.filter((h) => wanted.has(h.id))
    // Host yang dihapus atau dinonaktifkan langsung diputus, walau yang diminta host lain.
    for (const id of [...this.connections.keys()]) {
      if (!active.some((h) => h.id === id)) this.close(id)
    }
    return Promise.all(hosts.map((host) => this.collectOnce(host)))
  }

  /**
   * Halaman yang memantau ditinggalkan. Koneksi ditahan sebentar supaya berpindah halaman tidak
   * login ulang ke semua server.
   */
  release(): void {
    for (const conn of this.connections.values()) conn.recheck = true
    this.touch(RELEASE_MS)
  }

  stop(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
    for (const id of [...this.connections.keys()]) this.close(id)
  }

  async forgetHostKey(hostId: string): Promise<void> {
    const host = (await this.deps.inventory.listHosts()).find((h) => h.id === hostId)
    if (!host) throw new Error(t('Host tidak ditemukan.'))
    this.close(host.id)
    await this.deps.verifier.forget(host.address, host.port || 22)
  }

  /** Aksi cepat untuk service yang gagal: lihat log, restart, atau hapus status gagalnya. */
  async serviceAction(
    hostId: string,
    unit: string,
    action: ServiceAction
  ): Promise<ServiceActionResult> {
    if (!UNIT.test(unit)) throw new Error(t('Nama service tidak valid.'))
    if (!SERVICE_ACTIONS.includes(action)) throw new Error(t('Aksi tidak dikenal.'))
    const host = await this.activeHost(hostId)
    if (action === 'disable' && PROTECTED_UNITS.test(unit)) {
      throw new Error(
        t('{unit} dipakai untuk koneksi ke server, jadi tidak dimatikan dari sini.', { unit })
      )
    }
    if (host.becomeMethod === 'su' && !READ_ONLY_ACTIONS.includes(action)) {
      throw new Error(
        t(
          '{host} memakai su untuk root. Jalankan "{command}" lewat halaman Perintah dengan opsi root.',
          {
            host: host.name,
            command: `systemctl ${action === 'reset' ? 'reset-failed' : action === 'disable' ? 'disable --now' : action} ${unit}`
          }
        )
      )
    }
    const output = await this.run(host, (pw) => serviceScript(unit, action, pw), ACTION_TIMEOUT_MS)
    const clipped = clip(output)
    if (action === 'diagnose') {
      const diagnosis = parseDiagnosis(unit, output)
      return { ok: true, message: diagnosis.cause, output: '', diagnosis }
    }
    if (action !== 'logs' && output.includes('@@noroot')) {
      return {
        ok: false,
        message: t(
          'Butuh akses root. Simpan password sudo untuk {host} di Inventory, lalu coba lagi.',
          { host: host.name }
        ),
        output: ''
      }
    }
    if (BAD_PASSWORD.test(output)) {
      return {
        ok: false,
        message: t('Password sudo {host} yang tersimpan salah. Perbarui di Inventory.', {
          host: host.name
        }),
        output: clipped
      }
    }
    if (action === 'logs')
      return { ok: true, message: t('Log {name}', { name: unit }), output: clipped }
    if (action === 'restart' || action === 'start' || action === 'stop') {
      const state = /@@active (\S+)/.exec(output)?.[1] ?? 'unknown'
      const body = clipped.replace(/^@@active.*\n?/m, '')
      if (action === 'stop') {
        return state === 'active'
          ? {
              ok: false,
              message: t('{unit} masih berjalan setelah dihentikan.', { unit }),
              output: body
            }
          : { ok: true, message: t('{unit} dihentikan.', { unit }), output: body }
      }
      const started = action === 'start'
      return state === 'active'
        ? {
            ok: true,
            message: started
              ? t('{unit} berhasil dijalankan dan sekarang berjalan.', { unit })
              : t('{unit} berhasil di-restart dan sekarang berjalan.', { unit }),
            output: body
          }
        : {
            ok: false,
            message: started
              ? t(
                  '{unit} masih {state} setelah dijalankan. Lihat log di bawah untuk penyebabnya.',
                  { unit, state }
                )
              : t(
                  '{unit} masih {state} setelah di-restart. Lihat log di bawah untuk penyebabnya.',
                  { unit, state }
                ),
            output: body
          }
    }
    const code = /@@code (\d+)/.exec(output)?.[1]
    if (action === 'disable') {
      return code === '0'
        ? {
            ok: true,
            message: t('{unit} dihentikan dan tidak dinyalakan saat boot.', { unit }),
            output: ''
          }
        : { ok: false, message: t('Tidak bisa mematikan {unit}.', { unit }), output: clipped }
    }
    return code === '0'
      ? { ok: true, message: t('Status gagal {unit} dihapus.', { unit }), output: '' }
      : {
          ok: false,
          message: t('Tidak bisa menghapus status gagal {unit}.', { unit }),
          output: clipped
        }
  }

  /** Detail server per bagian. Hanya membaca; diambil saat tab dibuka, tidak ikut polling. */
  async inspect(hostId: string, section: InspectSection): Promise<HostInspect> {
    if (!SECTIONS.includes(section)) throw new Error(t('Bagian tidak dikenal.'))
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => inspectScript(section, pw), INSPECT_TIMEOUT_MS)
    return parseInspect(section, output)
  }

  /** Isi satu folder: subfolder dan file terbesar, beserta total folder itu. */
  async diskBrowse(hostId: string, path: string): Promise<DiskBrowse> {
    const clean = safeDiskPath(path)
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => browseScript(clean, pw), 180_000)
    return parseBrowse(output, clean)
  }

  /**
   * Cari penyebab disk penuh di satu filesystem: file terbesar, file terhapus yang masih dibuka
   * proses, dan tempat yang sering memakan disk (journal, Docker, cache, snap, dan lainnya).
   */
  async diskAnalyze(hostId: string, mount: string): Promise<DiskAnalysis> {
    const clean = safeDiskPath(mount)
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => analyzeScript(clean, pw), 240_000)
    return parseAnalysis(output, clean)
  }

  /** Pembersihan aman yang dipilih pengguna; melaporkan ruang yang kembali. */
  async diskCleanup(
    hostId: string,
    mount: string,
    action: DiskCleanup
  ): Promise<ServiceActionResult> {
    if (!(action in CLEANUPS)) throw new Error(t('Aksi pembersihan tidak dikenal.'))
    const clean = safeDiskPath(mount)
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => cleanupScript(action, clean, pw), 600_000)
    if (/@@noroot/.test(output)) {
      return {
        ok: false,
        message: t('Pembersihan butuh akses root di {host}. Isi password sudo di Edit host.', {
          host: host.name
        }),
        output: ''
      }
    }
    if (BAD_PASSWORD.test(output)) {
      return {
        ok: false,
        message: t('Password sudo {host} yang tersimpan salah.', { host: host.name }),
        output: ''
      }
    }
    const body = output
      .split('@@out')
      .slice(1)
      .join('')
      .replace(/^@@\w+.*\n?/gm, '')
      .trim()
    const code = /@@code (\d+)/.exec(output)?.[1]
    const freedKb = Number(/@@freed (-?\d+)/.exec(output)?.[1] ?? 0)
    const freed =
      freedKb > 0 ? ` ${t('{size} kembali tersedia.', { size: formatSize(freedKb) })}` : ''
    return code === '0'
      ? {
          ok: true,
          message: `${t('{label}: selesai.', { label: t(CLEANUPS[action].label) })}${freed}`,
          output: body
        }
      : {
          ok: false,
          message: t('{label} gagal.', { label: t(CLEANUPS[action].label) }),
          output: body
        }
  }

  /** Hentikan proses: TERM dulu, KILL bila dipaksa. */
  async processAction(hostId: string, pid: number, force: boolean): Promise<ServiceActionResult> {
    if (!Number.isInteger(pid) || pid <= 1) throw new Error(t('PID tidak valid.'))
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => killScript(pid, force, pw), ACTION_TIMEOUT_MS)
    if (BAD_PASSWORD.test(output)) {
      return {
        ok: false,
        message: t('Password sudo {host} yang tersimpan salah.', { host: host.name }),
        output: ''
      }
    }
    const body = output.replace(/^@@\w+.*\n?/gm, '').trim()
    return /@@code 0/.test(output)
      ? {
          ok: true,
          message: t('Sinyal {signal} dikirim ke PID {pid}.', {
            signal: force ? 'KILL' : 'TERM',
            pid
          }),
          output: ''
        }
      : {
          ok: false,
          message: NO_ROOT.test(output)
            ? t('Tidak bisa menghentikan PID {pid}. Proses milik user lain butuh akses root.', {
                pid
              })
            : t('Tidak bisa menghentikan PID {pid}.', { pid }),
          output: body
        }
  }

  async containerAction(
    hostId: string,
    id: string,
    action: ContainerAction
  ): Promise<ServiceActionResult> {
    if (!CONTAINER_ID.test(id)) throw new Error(t('ID container tidak valid.'))
    if (!CONTAINER_ACTIONS.includes(action)) throw new Error(t('Aksi tidak dikenal.'))
    const host = await this.activeHost(hostId)
    const output = await this.run(host, (pw) => containerScript(id, action, pw), ACTION_TIMEOUT_MS)
    const body = clip((output.split('@@out\n')[1] ?? '').replace(/^@@code.*\n?/m, '').trimEnd())
    if (action === 'logs') return { ok: true, message: t('Log {name}', { name: id }), output: body }
    const ok = /@@code 0/.test(output)
    const message = {
      restart: ok
        ? t('Container {id} di-restart.', { id })
        : t('Container {id} gagal di-restart.', { id }),
      stop: ok
        ? t('Container {id} dihentikan.', { id })
        : t('Container {id} gagal dihentikan.', { id }),
      start: ok
        ? t('Container {id} dijalankan.', { id })
        : t('Container {id} gagal dijalankan.', { id })
    }[action]
    return ok ? { ok: true, message, output: '' } : { ok: false, message, output: body }
  }

  private async activeHost(hostId: string): Promise<Host> {
    const host = (await this.deps.inventory.listHosts()).find((h) => h.id === hostId)
    if (!host) throw new Error(t('Host tidak ditemukan.'))
    if (host.disabled) throw new Error(t('Host {name} sedang nonaktif.', { name: host.name }))
    return host
  }

  /** Jalankan skrip di koneksi monitoring yang sudah ada (atau buka yang baru). */
  private async run(
    host: Host,
    script: (sudoPassword: string | null) => string,
    timeout: number
  ): Promise<string> {
    this.busy++
    try {
      const conn = await withTimeout(
        this.connection(host),
        CONNECT_TIMEOUT_MS,
        t('Waktu habis saat menghubungi host.')
      )
      const password =
        host.becomeMethod === 'su' ? null : await this.deps.inventory.sudoPasswordFor(host.id)
      const raw = await execScript(conn.client, script(password), timeout)
      return raw.replace(/\r/g, '')
    } finally {
      this.busy--
      this.touch()
    }
  }

  /** Satu pengambilan per host pada satu waktu, walau polling datang bertumpuk. */
  private collectOnce(host: Host): Promise<HostMetrics> {
    const existing = this.running.get(host.id)
    if (existing) return existing
    const task = this.collect(host).finally(() => this.running.delete(host.id))
    this.running.set(host.id, task)
    return task
  }

  private async collect(host: Host): Promise<HostMetrics> {
    const started = Date.now()
    const base = { hostId: host.id, collectedAt: new Date().toISOString() }

    try {
      const conn = await withTimeout(
        this.connection(host),
        CONNECT_TIMEOUT_MS,
        t('Waktu habis saat menghubungi host.')
      )
      const first = !conn.cpu || Boolean(conn.recheck)
      conn.recheck = false
      const output = await execScript(conn.client, collectScript(first), COLLECT_TIMEOUT_MS)
      const sample = parseSample(output)
      const now = Date.now()

      let cpu: number | null = null
      if (sample.cpuSecond && sample.cpu) cpu = cpuPercent(sample.cpu, sample.cpuSecond)
      else if (sample.cpu && conn.cpu) cpu = cpuPercent(conn.cpu, sample.cpu)

      let rxRate: number | null = null
      let txRate: number | null = null
      if (sample.net && conn.net && conn.at) {
        const seconds = (now - conn.at) / 1000
        if (seconds > 0) {
          rxRate = Math.max(0, (sample.net.rx - conn.net.rx) / seconds)
          txRate = Math.max(0, (sample.net.tx - conn.net.tx) / seconds)
        }
      }

      conn.sudo = sample.metrics.sudo ?? conn.sudo
      conn.cpu = sample.cpuSecond ?? sample.cpu
      conn.net = sample.net
      conn.at = now

      return {
        ...base,
        ...sample.metrics,
        status: 'online',
        durationMs: now - started,
        cpuPercent: cpu,
        sudo: conn.sudo,
        network: sample.net ? { rxRate, txRate } : undefined
      }
    } catch (error) {
      this.close(host.id)
      const issue = issueOf(error)
      return {
        ...base,
        status: issue === 'network' ? 'offline' : 'error',
        error: toMessage(error),
        issue,
        durationMs: Date.now() - started
      }
    }
  }

  private async connection(host: Host): Promise<Connection> {
    const signature = signatureOf(host)
    const current = this.connections.get(host.id)
    if (current?.signature === signature) return current
    if (current) this.close(host.id)

    const waiting = this.pending.get(host.id)
    if (waiting) return waiting

    const task = this.open(host, signature).finally(() => this.pending.delete(host.id))
    this.pending.set(host.id, task)
    return task
  }

  private async open(host: Host, signature: string): Promise<Connection> {
    const client = await this.deps.connector.connect(host)

    const conn: Connection = { client, signature }
    client.on('close', () => {
      if (this.connections.get(host.id) === conn) this.connections.delete(host.id)
    })
    this.connections.set(host.id, conn)
    return conn
  }

  private close(hostId: string): void {
    const conn = this.connections.get(hostId)
    if (!conn) return
    this.connections.delete(hostId)
    conn.client.end()
  }

  private touch(ms = IDLE_MS): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => (this.busy ? this.touch() : this.stop()), ms)
  }
}
