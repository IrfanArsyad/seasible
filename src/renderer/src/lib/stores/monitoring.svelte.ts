import { untrack } from 'svelte'
import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import type { Host, HostMetrics } from '@shared/types'
import type { SparkPoint } from '../components/ui'
import { tk } from '@shared/i18n'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'

/** Jumlah titik riwayat per host (5 detik x 60 = 5 menit pada interval default). */
const HISTORY = 60
const INTERVAL_KEY = 'seasible.monitoring.interval'

export const INTERVAL_OPTIONS = [
  { value: '5000', label: tk('Tiap 5 detik') },
  { value: '10000', label: tk('Tiap 10 detik') },
  { value: '30000', label: tk('Tiap 30 detik') },
  { value: '60000', label: tk('Tiap menit') }
]

export interface HostHistory {
  cpu: SparkPoint[]
  memory: SparkPoint[]
  /** Load average 1 menit. */
  load: SparkPoint[]
  /** Laju unduh dan unggah jaringan (byte/detik). */
  rx: SparkPoint[]
  tx: SparkPoint[]
  /** Persen swap terpakai. */
  swap: SparkPoint[]
}

const EMPTY_HISTORY: HostHistory = { cpu: [], memory: [], load: [], rx: [], tx: [], swap: [] }

/** Persen RAM terpakai (total dikurangi yang tersedia). */
export function memoryPercent(m: HostMetrics): number | null {
  if (!m.memory?.totalKb) return null
  return ((m.memory.totalKb - m.memory.availableKb) / m.memory.totalKb) * 100
}

export function diskPercent(disk: { usedKb: number; totalKb: number }): number {
  return disk.totalKb ? (disk.usedKb / disk.totalKb) * 100 : 0
}

/** Disk paling penuh, yang paling perlu diperhatikan. */
export function fullestDisk(m: HostMetrics): { mount: string; percent: number } | null {
  const disks = m.disks ?? []
  if (!disks.length) return null
  const top = disks.reduce((a, b) => (diskPercent(b) > diskPercent(a) ? b : a))
  return { mount: top.mount, percent: diskPercent(top) }
}

/** Cara host ini mendapat akses root, dalam kalimat. */
export function sudoLabel(host: Host, m: HostMetrics): string {
  if (m.sudo === 'root') return t('Login langsung sebagai root')
  if (host.becomeMethod === 'su') {
    return host.hasSudoPassword
      ? t('su ke root, password root tersimpan')
      : t('su ke root, password root belum diisi')
  }
  switch (m.sudo) {
    case 'nopasswd':
      return host.hasSudoPassword
        ? t('sudo tanpa password (password tersimpan sebagai cadangan)')
        : t('sudo tanpa password, siap dipakai')
    case 'password':
      return host.hasSudoPassword
        ? t('sudo, password tersimpan')
        : t('sudo meminta password (belum diisi)')
    case 'none':
      return t('Tidak ada sudo. Pakai su ke root di Edit host')
    default:
      return '–'
  }
}

/** Host online yang butuh perhatian: disk/RAM hampir penuh atau ada service gagal. */
export function needsAttention(m: HostMetrics): boolean {
  if (m.status !== 'online') return false
  return (
    (fullestDisk(m)?.percent ?? 0) >= 90 ||
    (memoryPercent(m) ?? 0) >= 90 ||
    (m.failedServices?.length ?? 0) > 0
  )
}

/** Host yang offline dicoba lebih jarang supaya tidak membebani jaringan. */
const OFFLINE_RETRY_MS = 30_000

/**
 * Polling kondisi host selama halaman yang memakainya terbuka. Setiap host punya jadwal
 * sendiri, jadi host yang lambat atau mati tidak menahan host lain. Beberapa pemakai
 * (Dashboard, Monitoring) boleh berlangganan sekaligus; polling berhenti saat jendela tidak
 * terlihat atau tidak ada pemakai lagi. Koneksinya ditahan main process sebentar, jadi
 * berpindah halaman tidak membuka ulang koneksi ke semua server.
 */
class MonitoringStore {
  metrics = new SvelteMap<string, HostMetrics>()
  history = new SvelteMap<string, HostHistory>()
  interval = $state(Number(localStorage.getItem(INTERVAL_KEY)) || 5000)
  paused = $state(false)
  lastUpdated = $state<number | null>(null)
  private inflight = new SvelteSet<string>()

  private subscribers = new Map<symbol, () => string[]>()
  private timers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.subscribers.size) this.refresh()
    })
  }

  /** Ada pengambilan yang sedang berjalan. */
  get loading(): boolean {
    return this.inflight.size > 0
  }

  /**
   * Mulai polling untuk host yang dikembalikan `hostIds`. Getter ini reaktif: host yang
   * baru muncul (inventory selesai dimuat, filter diganti) langsung diambil datanya.
   * Kembalikan fungsi berhenti.
   */
  subscribe(hostIds: () => string[]): () => void {
    const id = Symbol()
    this.subscribers.set(id, hostIds)
    const stopWatching = $effect.root(() => {
      $effect(() => {
        const ids = hostIds()
        untrack(() => {
          for (const hostId of ids) {
            if (!this.timers.has(hostId) && !this.inflight.has(hostId)) void this.poll(hostId)
          }
        })
      })
    })
    return () => {
      stopWatching()
      this.subscribers.delete(id)
      if (!this.subscribers.size) {
        this.clearTimers()
        void api.monitoring.release()
      }
    }
  }

  setInterval(ms: number): void {
    this.interval = ms
    localStorage.setItem(INTERVAL_KEY, String(ms))
    this.refresh()
  }

  togglePause(): void {
    this.paused = !this.paused
    if (this.paused) this.clearTimers()
    else this.refresh()
  }

  /** Ambil semua host yang sedang dipantau sekarang juga. */
  refresh(): void {
    this.clearTimers()
    for (const id of this.wanted()) void this.poll(id)
  }

  /** Ambil satu host sekarang, misalnya setelah host diperbaiki. Diabaikan bila tidak dipantau. */
  retry(hostId: string): void {
    if (!this.wanted().has(hostId)) return
    const timer = this.timers.get(hostId)
    if (timer) clearTimeout(timer)
    this.timers.delete(hostId)
    void this.poll(hostId)
  }

  async forgetHostKey(hostId: string): Promise<void> {
    await api.monitoring.forgetHostKey(hostId)
    await this.poll(hostId)
  }

  private wanted(): Set<string> {
    return new Set([...this.subscribers.values()].flatMap((get) => get()))
  }

  private async poll(hostId: string): Promise<void> {
    if (this.inflight.has(hostId)) return
    this.inflight.add(hostId)
    try {
      const [result] = await api.monitoring.snapshot([hostId])
      if (result) this.record(result)
    } catch {
      // Error IPC saja; kegagalan per host sudah dilaporkan sebagai status host.
    } finally {
      this.inflight.delete(hostId)
      this.schedule(hostId)
    }
  }

  private record(m: HostMetrics): void {
    this.metrics.set(m.hostId, m)
    this.lastUpdated = Date.now()
    const t = new Date(m.collectedAt).getTime()
    const prev = this.history.get(m.hostId) ?? EMPTY_HISTORY
    const online = m.status === 'online'
    const add = (series: SparkPoint[], v: number | null | undefined): SparkPoint[] =>
      [...series, { t, v: online ? (v ?? null) : null }].slice(-HISTORY)
    const swapTotal = m.memory?.swapTotalKb ?? 0
    this.history.set(m.hostId, {
      cpu: add(prev.cpu, m.cpuPercent),
      memory: add(prev.memory, memoryPercent(m)),
      load: add(prev.load, m.load?.[0]),
      rx: add(prev.rx, m.network?.rxRate),
      tx: add(prev.tx, m.network?.txRate),
      swap: add(
        prev.swap,
        swapTotal ? ((swapTotal - (m.memory?.swapFreeKb ?? 0)) / swapTotal) * 100 : null
      )
    })
  }

  private schedule(hostId: string): void {
    const existing = this.timers.get(hostId)
    if (existing) clearTimeout(existing)
    this.timers.delete(hostId)
    if (this.paused || document.hidden || !this.wanted().has(hostId)) return

    const online = this.metrics.get(hostId)?.status === 'online'
    const delay = online ? this.interval : Math.max(this.interval, OFFLINE_RETRY_MS)
    this.timers.set(
      hostId,
      setTimeout(() => void this.poll(hostId), delay)
    )
  }

  private clearTimers(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }
}

export const monitoring = new MonitoringStore()
