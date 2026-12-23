import type { DiskUsage, HostMetrics, ProcessInfo, SudoAccess } from '@shared/types'
import { t } from '../app/locale'

/**
 * Skrip POSIX sh yang hanya membaca kondisi server (tanpa mengubah apa pun).
 * Setiap bagian diawali penanda `@@nama`. Perintah yang tidak ada di host
 * (misalnya systemctl di container) dilewati tanpa error.
 *
 * `first` menandai pengambilan pertama pada sebuah koneksi: /proc/stat diambil dua kali
 * dengan jeda singkat supaya persen CPU langsung tersedia, dan akses sudo dicek sekali.
 * `sudo -n true` tidak pernah meminta password dan tidak mengubah apa pun, tetapi tercatat
 * di log auth server, jadi tidak diulang setiap polling.
 */
const SUDO_CHECK =
  'echo @@sudo; if [ "$(id -u)" = 0 ]; then echo root; ' +
  'elif ! command -v sudo >/dev/null 2>&1; then echo none; ' +
  'elif sudo -n true </dev/null >/dev/null 2>&1; then echo nopasswd; else echo password; fi'

const SUDO_VALUES: SudoAccess[] = ['root', 'nopasswd', 'password', 'none']

export function collectScript(first: boolean): string {
  return [
    'LC_ALL=C; export LC_ALL',
    'echo @@hostname; hostname 2>/dev/null || cat /proc/sys/kernel/hostname',
    'echo @@os; (. /etc/os-release 2>/dev/null; echo "${PRETTY_NAME:-}")',
    'echo @@kernel; uname -sr',
    'echo @@uptime; cat /proc/uptime',
    'echo @@load; cat /proc/loadavg',
    'echo @@cores; nproc 2>/dev/null || grep -c ^processor /proc/cpuinfo',
    'echo @@cpu; head -n 1 /proc/stat',
    ...(first ? ['sleep 0.5', 'echo @@cpu2; head -n 1 /proc/stat', SUDO_CHECK] : []),
    "echo @@mem; grep -E '^(MemTotal|MemAvailable|SwapTotal|SwapFree):' /proc/meminfo",
    'echo @@disk; df -P -k 2>/dev/null | tail -n +2',
    "echo @@ro; awk '$4 ~ /(^|,)ro(,|$)/ {print $2}' /proc/mounts 2>/dev/null",
    'echo @@net; tail -n +3 /proc/net/dev',
    'echo @@ps; ps -eo pid=,user=,pcpu=,pmem=,comm= --sort=-pcpu 2>/dev/null | head -n 8',
    "echo @@failed; systemctl --failed --no-legend --plain 2>/dev/null | awk '{print $1}' | head -n 20",
    'echo @@end',
    ''
  ].join('\n')
}

export interface CpuCounters {
  total: number
  idle: number
}

export interface NetCounters {
  rx: number
  tx: number
}

/** Hasil parse satu kali pengambilan. Penghitung mentah dipakai untuk menghitung laju. */
export interface Sample {
  metrics: Omit<HostMetrics, 'hostId' | 'status' | 'collectedAt' | 'durationMs'>
  cpu?: CpuCounters
  /** Pengambilan kedua dalam skrip yang sama, bila diminta. */
  cpuSecond?: CpuCounters
  net?: NetCounters
}

function sections(output: string): Map<string, string[]> {
  const result = new Map<string, string[]>()
  let current: string[] | null = null
  for (const line of output.split(/\r?\n/)) {
    const marker = /^@@([a-z0-9]+)$/.exec(line.trim())
    if (marker) {
      current = []
      result.set(marker[1], current)
    } else if (current && line.trim()) {
      current.push(line)
    }
  }
  return result
}

const num = (value: string | undefined): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function parseCpu(line: string | undefined): CpuCounters | undefined {
  if (!line?.startsWith('cpu')) return undefined
  // user nice system idle iowait irq softirq steal (guest sudah termasuk di user)
  const values = line.trim().split(/\s+/).slice(1, 9).map(num)
  if (values.length < 4) return undefined
  const total = values.reduce((a, b) => a + b, 0)
  return { total, idle: values[3] + (values[4] ?? 0) }
}

/** Persen CPU terpakai di antara dua pembacaan /proc/stat. */
export function cpuPercent(before: CpuCounters, after: CpuCounters): number | null {
  const total = after.total - before.total
  const idle = after.idle - before.idle
  if (total <= 0 || idle < 0) return null
  return Math.min(100, Math.max(0, (1 - idle / total) * 100))
}

const VIRTUAL_NET = /^(lo|veth|docker|br-|virbr|cni|flannel|cali|kube)/

export function parseNet(lines: string[]): NetCounters | undefined {
  let rx = 0
  let tx = 0
  let found = false
  for (const line of lines) {
    const [name, rest] = line.split(':')
    if (!rest || VIRTUAL_NET.test(name.trim())) continue
    const fields = rest.trim().split(/\s+/).map(num)
    rx += fields[0] ?? 0
    tx += fields[8] ?? 0
    found = true
  }
  return found ? { rx, tx } : undefined
}

/**
 * Hanya filesystem di perangkat sungguhan; snap, loop, tmpfs, dan mount read-only dilewati.
 * Mount read-only (image kernel, ISO) memang selalu 100% dan tidak perlu diperingatkan.
 */
export function parseDisks(lines: string[], readOnly: string[] = []): DiskUsage[] {
  const ro = new Set(readOnly.map((m) => m.trim()))
  const seen = new Set<string>()
  const disks: DiskUsage[] = []
  for (const line of lines) {
    const fields = line.trim().split(/\s+/)
    if (fields.length < 6) continue
    const [device, , used, available] = fields
    const mount = fields.slice(5).join(' ')
    if (!device.startsWith('/dev/') || device.startsWith('/dev/loop')) continue
    if (mount.startsWith('/snap/') || mount.startsWith('/boot/efi') || seen.has(device)) continue
    if (ro.has(mount) && mount !== '/') continue
    seen.add(device)
    const usedKb = num(used)
    disks.push({ device, mount, usedKb, totalKb: usedKb + num(available) })
  }
  return disks.sort((a, b) =>
    a.mount === '/' ? -1 : b.mount === '/' ? 1 : a.mount.localeCompare(b.mount)
  )
}

export function parseProcesses(lines: string[]): ProcessInfo[] {
  const processes: ProcessInfo[] = []
  for (const line of lines) {
    const [pid, user, cpu, memory, ...command] = line.trim().split(/\s+/)
    if (!pid || !command.length || command[0] === 'ps' || command[0] === 'sh') continue
    processes.push({
      pid: num(pid),
      user,
      cpu: num(cpu),
      memory: num(memory),
      command: command.join(' ')
    })
  }
  return processes.slice(0, 6)
}

function parseMemory(lines: string[]): Sample['metrics']['memory'] {
  const values: Record<string, number> = {}
  for (const line of lines) {
    const match = /^(\w+):\s+(\d+)/.exec(line)
    if (match) values[match[1]] = Number(match[2])
  }
  if (!values.MemTotal) return undefined
  return {
    totalKb: values.MemTotal,
    availableKb: values.MemAvailable ?? 0,
    swapTotalKb: values.SwapTotal ?? 0,
    swapFreeKb: values.SwapFree ?? 0
  }
}

export function parseSample(output: string): Sample {
  const parts = sections(output)
  if (!parts.has('end')) throw new Error(t('Jawaban host tidak lengkap. Apakah host ini Linux?'))

  const first = (name: string): string | undefined => parts.get(name)?.[0]?.trim()
  const load = first('load')?.split(/\s+/).slice(0, 3).map(num)
  const cpu = parseCpu(first('cpu'))
  const cpuSecond = parseCpu(first('cpu2'))
  const sudo = SUDO_VALUES.find((v) => v === first('sudo'))

  return {
    cpu,
    cpuSecond,
    net: parseNet(parts.get('net') ?? []),
    metrics: {
      hostname: first('hostname'),
      os: first('os') || undefined,
      kernel: first('kernel'),
      uptimeSeconds: Math.floor(num(first('uptime')?.split(/\s+/)[0])),
      cores: num(first('cores')) || undefined,
      load: load?.length === 3 ? [load[0], load[1], load[2]] : undefined,
      memory: parseMemory(parts.get('mem') ?? []),
      disks: parseDisks(parts.get('disk') ?? [], parts.get('ro') ?? []),
      processes: parseProcesses(parts.get('ps') ?? []),
      failedServices: (parts.get('failed') ?? []).map((l) => l.trim()).filter(Boolean),
      sudo
    }
  }
}
