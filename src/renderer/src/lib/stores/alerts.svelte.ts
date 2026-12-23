import type { ServerAlert } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { ai } from './ai.svelte'
import { router } from './router.svelte'
import { toast } from './toast.svelte'

const EXPANDED_KEY = 'seasible.alerts.open'
/** Satu slot toast untuk masalah baru, supaya notifikasi tidak bertumpuk di pojok layar. */
const TOAST_ID = 'server-alerts'

/** Masalah server dari pemantauan latar (main process), dengan jalan pintas diagnosa AI. */
class AlertsStore {
  active = $state<ServerAlert[]>([])
  checking = $state(false)
  /** Daftar masalah di Monitoring dibuka. Tertutup secara bawaan supaya halaman tetap ringkas. */
  expanded = $state(localStorage.getItem(EXPANDED_KEY) === '1')

  private connected = false

  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    void api.app.alerts().then((list) => (this.active = list))
    const offNew = api.app.onAlert((fresh) => this.notify(fresh))
    const offChanged = api.app.onAlertsChanged((list) => (this.active = list))
    const offOpen = api.app.onAlertOpen((alert) => this.diagnose(alert))
    return () => {
      offNew()
      offChanged()
      offOpen()
      this.connected = false
    }
  }

  setExpanded(value: boolean): void {
    this.expanded = value
    localStorage.setItem(EXPANDED_KEY, value ? '1' : '0')
  }

  /** Buka Monitoring dengan daftar masalah terbuka. */
  show(): void {
    this.setExpanded(true)
    router.go('monitoring')
  }

  /** Satu toast saja: masalah tunggal bisa langsung didiagnosa, banyak masalah diringkas. */
  private notify(fresh: ServerAlert[]): void {
    if (!fresh.length) return
    if (fresh.length === 1) {
      const [alert] = fresh
      toast.warning(
        alert.title,
        alert.detail,
        { label: t('Diagnosa AI'), onClick: () => this.diagnose(alert) },
        TOAST_ID
      )
      return
    }
    const hosts = [...new Set(fresh.map((a) => a.host))]
    const names = hosts.slice(0, 3).join(', ') + (hosts.length > 3 ? `, +${hosts.length - 3}` : '')
    toast.warning(
      t('{n} masalah server baru', { n: fresh.length }),
      names,
      { label: t('Lihat'), onClick: () => this.show() },
      TOAST_ID
    )
  }

  diagnose(alert: ServerAlert): void {
    ai.askNew(alert.prompt)
  }

  async check(): Promise<void> {
    this.checking = true
    try {
      this.active = await api.app.checkAlerts()
    } catch (error) {
      toast.error(
        t('Gagal mengecek server'),
        error instanceof Error ? error.message : String(error)
      )
    } finally {
      this.checking = false
    }
  }
}

export const alerts = new AlertsStore()
