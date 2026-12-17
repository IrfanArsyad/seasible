import type { Unsubscribe } from '@shared/ipc'
import type { RunRequest, RunSummary } from '@shared/types'
import { api } from '../api/client'
import { LogBuffer } from '../utils/log-buffer.svelte'

export const emptyRunRequest = (): RunRequest => ({
  playbook: '',
  limit: '',
  checkMode: false,
  verbosity: 0,
  extraVars: '',
  environment: ''
})

class RunStore {
  items = $state<RunSummary[]>([])
  selectedId = $state<string | null>(null)
  /** Isian form run. Halaman lain (misalnya Playbooks) boleh mengisinya lebih dulu. */
  draft = $state<RunRequest>(emptyRunRequest())

  selected = $derived(this.items.find((r) => r.id === this.selectedId) ?? null)
  activeCount = $derived(this.items.filter((r) => r.status === 'running').length)

  private readonly buffers = new Map<string, LogBuffer>()
  private readonly waiters = new Map<string, ((run: RunSummary) => void)[]>()

  /** Dengarkan event dari main process. Panggil sekali di root aplikasi. */
  connect(): Unsubscribe {
    const offOutput = api.runs.onOutput(({ runId, chunk }) => this.buffer(runId).push(chunk))
    const offStatus = api.runs.onStatus((run) => this.upsert(run))
    return () => {
      offOutput()
      offStatus()
    }
  }

  async load(): Promise<void> {
    this.items = await api.runs.list()
  }

  async start(request: RunRequest): Promise<RunSummary> {
    const run = await api.runs.start($state.snapshot(request) as RunRequest)
    this.upsert(run)
    this.selectedId = run.id
    return run
  }

  cancel(id: string): Promise<void> {
    return api.runs.cancel(id)
  }

  /** Jalankan ulang run lama dengan playbook dan opsi yang sama, lalu pilih run barunya. */
  async rerun(id: string): Promise<RunSummary> {
    const run = await api.runs.rerun(id)
    this.upsert(run)
    this.selectedId = run.id
    return run
  }

  async remove(id: string): Promise<void> {
    await api.runs.remove(id)
    this.forget([id])
  }

  /** Hapus semua run yang sudah selesai; run yang masih berjalan tetap ditampilkan. */
  async clear(): Promise<void> {
    await api.runs.clear()
    this.forget(this.items.filter((r) => r.status !== 'running').map((r) => r.id))
  }

  /** Ambil log sebuah run. Log run lama dimuat dari disk sekali saja. */
  async openLog(runId: string): Promise<LogBuffer> {
    const existing = this.buffers.get(runId)
    if (existing) return existing

    const buffer = this.buffer(runId)
    const history = await api.runs.log(runId)
    if (history) buffer.push(history)
    return buffer
  }

  /** Catat run yang dimulai dari fitur lain (database, workflow) agar ikut terpantau. */
  track(run: RunSummary): void {
    this.upsert(run)
  }

  /** Tunggu sampai run selesai (sukses, gagal, atau dibatalkan). */
  waitFor(id: string): Promise<RunSummary> {
    const known = this.items.find((r) => r.id === id)
    if (known && known.status !== 'running') return Promise.resolve(known)
    return new Promise((resolve) => {
      this.waiters.set(id, [...(this.waiters.get(id) ?? []), resolve])
    })
  }

  prefill(patch: Partial<RunRequest>): void {
    this.draft = { ...this.draft, ...patch }
  }

  private forget(ids: string[]): void {
    const gone = new Set(ids)
    this.items = this.items.filter((r) => !gone.has(r.id))
    for (const id of gone) this.buffers.delete(id)
    if (this.selectedId && gone.has(this.selectedId)) this.selectedId = null
  }

  private buffer(runId: string): LogBuffer {
    let buffer = this.buffers.get(runId)
    if (!buffer) {
      buffer = new LogBuffer()
      this.buffers.set(runId, buffer)
    }
    return buffer
  }

  private upsert(run: RunSummary): void {
    const index = this.items.findIndex((r) => r.id === run.id)
    if (index >= 0) this.items[index] = run
    else this.items = [run, ...this.items]

    if (run.status !== 'running') {
      this.waiters.get(run.id)?.forEach((resolve) => resolve(run))
      this.waiters.delete(run.id)
    }
  }
}

export const runs = new RunStore()
