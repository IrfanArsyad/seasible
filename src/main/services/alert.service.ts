import { BrowserWindow, Notification } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { ServerAlert } from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { evaluateHost } from '../monitoring/alerts'
import type { InventoryService } from './inventory.service'
import type { MonitoringService } from './monitoring.service'
import type { SettingsService } from './settings.service'

export interface AlertDeps {
  settings: SettingsService
  inventory: InventoryService
  monitoring: MonitoringService
  events: EventBus
  /** Munculkan jendela utama, dipanggil saat notifikasi diklik. */
  focus: () => void
}

/** Jeda sebelum pengecekan pertama, supaya start aplikasi tidak terbebani SSH ke semua server. */
const FIRST_CHECK_MS = 60_000

/**
 * Pemantauan latar: cek semua server berkala dan beri tahu masalah baru (server tak terjangkau,
 * disk atau RAM hampir penuh, service gagal). Masalah yang sama tidak diberitahukan ulang
 * sampai pulih lalu muncul lagi.
 */
export class AlertService {
  private timer: NodeJS.Timeout | null = null
  private active = new Map<string, ServerAlert>()
  private checking: Promise<ServerAlert[]> | null = null

  constructor(private readonly deps: AlertDeps) {}

  start(): void {
    this.schedule(FIRST_CHECK_MS)
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  list(): ServerAlert[] {
    return [...this.active.values()]
  }

  /** Cek sekarang. Panggilan yang bersamaan memakai pengecekan yang sama. */
  check(): Promise<ServerAlert[]> {
    this.checking ??= this.run().finally(() => (this.checking = null))
    return this.checking
  }

  private schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.tick(), ms)
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    let minutes = 5
    try {
      const { alerts } = await this.deps.settings.getSettings()
      minutes = alerts.intervalMinutes
      if (alerts.enabled) await this.check()
      else if (this.active.size) {
        this.active.clear()
        this.changed()
      }
    } catch {
      // Gagal mengecek (misalnya inventory rusak) tidak boleh menghentikan jadwal berikutnya.
    } finally {
      this.schedule(minutes * 60_000)
    }
  }

  private async run(): Promise<ServerAlert[]> {
    const { alerts: config } = await this.deps.settings.getSettings()
    const hosts = (await this.deps.inventory.listHosts()).filter((h) => !h.disabled)
    const metrics = hosts.length ? await this.deps.monitoring.snapshot(hosts.map((h) => h.id)) : []
    const found = new Map<string, ServerAlert>()
    for (const m of metrics) {
      const host = hosts.find((h) => h.id === m.hostId)
      if (!host) continue
      for (const alert of evaluateHost(host, m, config)) {
        // Masalah yang masih berlangsung mempertahankan waktu pertama kali terlihat.
        const since = this.active.get(alert.key)?.at
        found.set(alert.key, since ? { ...alert, at: since } : alert)
      }
    }
    const fresh = [...found.values()].filter((a) => !this.active.has(a.key))
    this.active = found
    if (fresh.length) this.notify(fresh)
    this.changed()
    return this.list()
  }

  private changed(): void {
    this.deps.events.emit(IpcChannels.app.alertsChanged, this.list())
  }

  private notify(fresh: ServerAlert[]): void {
    // Di dalam aplikasi muncul sebagai toast dengan tombol diagnosa.
    this.deps.events.emit(IpcChannels.app.alert, fresh)
    // Notifikasi Windows hanya bila aplikasi sedang tidak dilihat.
    if (BrowserWindow.getFocusedWindow() || !Notification.isSupported()) return
    const first = fresh[0]
    const notification = new Notification({
      title: fresh.length > 1 ? `${fresh.length} masalah server baru` : first.title,
      body:
        fresh.length > 1
          ? `${fresh
              .slice(0, 4)
              .map((a) => a.title)
              .join('\n')}\nKlik untuk diagnosa dengan AI.`
          : `${first.detail} Klik untuk diagnosa dengan AI.`
    })
    notification.on('click', () => {
      this.deps.focus()
      this.deps.events.emit(IpcChannels.app.alertOpen, first)
    })
    notification.show()
  }
}
