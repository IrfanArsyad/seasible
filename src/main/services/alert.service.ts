import { BrowserWindow } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { AlertSettings, Host, HostMetrics, ServerAlert, TelegramSettings } from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { t } from '../app/locale'
import { showNotification } from '../app/notify'
import { evaluateHost } from '../monitoring/alerts'
import { notifyTelegram } from '../monitoring/telegram'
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
  private readonly listeners = new Set<(alerts: ServerAlert[]) => void>()

  constructor(private readonly deps: AlertDeps) {}

  start(): void {
    this.schedule(FIRST_CHECK_MS)
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Dipanggil setiap kali daftar masalah aktif berubah (misalnya untuk ikon tray). */
  onChange(listener: (alerts: ServerAlert[]) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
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

  /**
   * Hasil monitoring dari halaman Monitoring (refresh beberapa detik sekali) ikut memperbarui
   * daftar masalah, supaya masalah yang sudah dibereskan langsung hilang tanpa menunggu
   * pengecekan latar berikutnya. Hanya host yang ada di hasil itu yang disentuh.
   */
  async ingest(metrics: HostMetrics[]): Promise<void> {
    if (!metrics.length) return
    const { alerts: config } = await this.deps.settings.getSettings()
    if (!config.enabled) return
    const hosts = (await this.deps.inventory.listHosts()).filter((h) => !h.disabled)
    // Satu snapshot yang timeout tidak langsung dianggap server mati: status offline baru
    // diumumkan oleh pengecekan latar, tapi pemulihannya boleh terlihat dari sini.
    this.apply(hosts, metrics, config, { addOffline: false })
  }

  private async run(): Promise<ServerAlert[]> {
    const { alerts: config } = await this.deps.settings.getSettings()
    const hosts = (await this.deps.inventory.listHosts()).filter((h) => !h.disabled)
    const metrics = hosts.length ? await this.deps.monitoring.snapshot(hosts.map((h) => h.id)) : []
    // Pengecekan latar mencakup semua host: host yang sudah dihapus atau dinonaktifkan ikut bersih.
    this.apply(hosts, metrics, config, { addOffline: true, all: true })
    return this.list()
  }

  private apply(
    hosts: Host[],
    metrics: HostMetrics[],
    config: AlertSettings,
    options: { addOffline: boolean; all?: boolean }
  ): void {
    const now = new Date().toISOString()
    const checked = new Set(metrics.map((m) => m.hostId))
    const found = new Map<string, ServerAlert>()
    // Masalah host yang tidak ikut dicek kali ini dibiarkan apa adanya.
    if (!options.all) {
      for (const [key, alert] of this.active) if (!checked.has(alert.hostId)) found.set(key, alert)
    }
    for (const m of metrics) {
      const host = hosts.find((h) => h.id === m.hostId)
      if (!host) continue
      for (const alert of evaluateHost(host, m, config, now)) {
        const previous = this.active.get(alert.key)
        if (!previous && alert.kind === 'offline' && !options.addOffline) continue
        // Masalah yang masih berlangsung mempertahankan waktu pertama kali terlihat.
        found.set(alert.key, { ...alert, at: previous?.at ?? now, checkedAt: now })
      }
    }
    const fresh = [...found.values()].filter((a) => !this.active.has(a.key))
    const recovered = [...this.active.values()].filter((a) => !found.has(a.key))
    // Semua tetap normal: tidak ada yang perlu dikabarkan. Ini terjadi di setiap refresh Monitoring.
    if (!found.size && !this.active.size) return
    this.active = found
    if (fresh.length) this.notify(fresh)
    if (fresh.length || recovered.length) void this.sendTelegram(config.telegram, fresh, recovered)
    this.changed()
  }

  private changed(): void {
    const list = this.list()
    this.deps.events.emit(IpcChannels.app.alertsChanged, list)
    for (const listener of this.listeners) listener(list)
  }

  private async sendTelegram(
    config: TelegramSettings,
    fresh: ServerAlert[],
    recovered: ServerAlert[]
  ): Promise<void> {
    try {
      const token = config.enabled ? await this.deps.settings.getTelegramToken() : null
      await notifyTelegram(config, token, fresh, recovered)
    } catch (error) {
      // Kegagalan Telegram tidak boleh mengganggu pemantauan; cukup diberitahukan di aplikasi.
      const reason = error instanceof Error ? error.message : String(error)
      this.deps.events.emit(
        IpcChannels.app.error,
        t('Notifikasi Telegram gagal: {reason}', { reason })
      )
    }
  }

  private notify(fresh: ServerAlert[]): void {
    // Di dalam aplikasi muncul sebagai toast dengan tombol diagnosa.
    this.deps.events.emit(IpcChannels.app.alert, fresh)
    // Notifikasi sistem hanya bila aplikasi sedang tidak dilihat.
    if (BrowserWindow.getFocusedWindow()) return
    const first = fresh[0]
    showNotification(
      {
        title: fresh.length > 1 ? t('{n} masalah server baru', { n: fresh.length }) : first.title,
        body:
          fresh.length > 1
            ? `${fresh
                .slice(0, 4)
                .map((a) => a.title)
                .join('\n')}\n${t('Klik untuk diagnosa dengan AI.')}`
            : `${first.detail} ${t('Klik untuk diagnosa dengan AI.')}`
      },
      () => {
        this.deps.focus()
        this.deps.events.emit(IpcChannels.app.alertOpen, first)
      }
    )
  }
}
