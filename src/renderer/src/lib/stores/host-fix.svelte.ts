import { SvelteMap } from 'svelte/reactivity'
import type { HostFixJob, SecurityFixId } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { attempt } from '../utils/action'
import { changedAt, type LastFix } from '../utils/host-change'
import { monitoring } from './monitoring.svelte'
import { toast } from './toast.svelte'

/** Perbaikan yang berjalan di server, satu per host. Tetap terpantau walau detail server ditutup. */
class HostFixStore {
  jobs = new SvelteMap<string, HostFixJob>()
  /** Perbaikan terakhir yang selesai; tetap diingat walau hasilnya sudah ditutup. */
  private last = new SvelteMap<string, LastFix>()

  connect(): () => void {
    void api.monitoring
      .fixes()
      .then((list) => {
        for (const job of list) this.keep(job)
      })
      .catch(() => undefined)
    return api.monitoring.onFix((job) => this.receive(job))
  }

  running(hostId: string): boolean {
    return this.jobs.get(hostId)?.status === 'running'
  }

  finishedAt(hostId: string): number {
    return this.last.get(hostId)?.at ?? 0
  }

  /** Kapan keadaan server terakhir berubah; null selama server masih akan restart. */
  changedAt(hostId: string): number | null {
    return changedAt(this.last.get(hostId), monitoring.metrics.get(hostId))
  }

  async start(hostId: string, ids: SecurityFixId[]): Promise<void> {
    await attempt(() => api.monitoring.startFix(hostId, ids))
  }

  /** Perbaikan ternyata masih berjalan di server, misalnya aplikasi sempat ditutup. */
  async resume(hostId: string): Promise<void> {
    if (!this.running(hostId)) await attempt(() => api.monitoring.resumeFix(hostId))
  }

  dismiss(hostId: string): void {
    this.jobs.delete(hostId)
    void api.monitoring.dismissFix(hostId).catch(() => undefined)
  }

  private keep(job: HostFixJob): void {
    this.jobs.set(job.hostId, job)
    if (job.finishedAt)
      this.last.set(job.hostId, {
        at: Date.parse(job.finishedAt),
        rebooting: Boolean(job.rebooting)
      })
  }

  private receive(job: HostFixJob): void {
    this.keep(job)
    if (job.status === 'running') return
    monitoring.retry(job.hostId)
    const notes = job.steps.filter((s) => job.status === 'success' || s.status === 'failed')
    const detail = [job.message, ...notes.map((s) => s.note)].filter(Boolean).join(' ')
    if (job.status === 'success')
      toast.success(t('{host}: perbaikan selesai', { host: job.hostName }), detail || undefined)
    else if (job.detached) toast.warning(t('{host}: koneksi putus', { host: job.hostName }), detail)
    else toast.error(t('{host}: perbaikan gagal', { host: job.hostName }), detail || undefined)
  }
}

export const hostFixes = new HostFixStore()
