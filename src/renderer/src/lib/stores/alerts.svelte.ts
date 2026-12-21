import type { ServerAlert } from '@shared/types'
import { api } from '../api/client'
import { ai } from './ai.svelte'
import { toast } from './toast.svelte'

/** Masalah server dari pemantauan latar (main process), dengan jalan pintas diagnosa AI. */
class AlertsStore {
  active = $state<ServerAlert[]>([])
  checking = $state(false)

  private connected = false

  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    void api.app.alerts().then((list) => (this.active = list))
    const offNew = api.app.onAlert((fresh) => {
      for (const alert of fresh.slice(0, 3))
        toast.warning(alert.title, alert.detail, {
          label: 'Diagnosa AI',
          onClick: () => this.diagnose(alert)
        })
      if (fresh.length > 3)
        toast.info(`${fresh.length - 3} masalah lain`, 'Lihat di halaman Monitoring.')
    })
    const offChanged = api.app.onAlertsChanged((list) => (this.active = list))
    const offOpen = api.app.onAlertOpen((alert) => this.diagnose(alert))
    return () => {
      offNew()
      offChanged()
      offOpen()
      this.connected = false
    }
  }

  diagnose(alert: ServerAlert): void {
    ai.askNew(alert.prompt)
  }

  async check(): Promise<void> {
    this.checking = true
    try {
      this.active = await api.app.checkAlerts()
    } catch (error) {
      toast.error('Gagal mengecek server', error instanceof Error ? error.message : String(error))
    } finally {
      this.checking = false
    }
  }
}

export const alerts = new AlertsStore()
