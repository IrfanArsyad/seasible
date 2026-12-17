import type { CloneJob, CloneScan, CloneTarget } from '@shared/types'
import { api } from '../api/client'
import { formatKb } from '../utils/format'

export interface CloneCheck {
  tone: 'danger' | 'warning'
  text: string
}

/** Clone server: pindai server lama, periksa server baru, pilih isi, lalu salin. */
class CloneStore {
  sourceId = $state('')
  targetId = $state('')
  scan = $state.raw<CloneScan | null>(null)
  target = $state.raw<CloneTarget | null>(null)
  selected = $state<string[]>([])
  stopContainers = $state(true)
  scanning = $state(false)
  scanError = $state<string | null>(null)
  targetError = $state<string | null>(null)
  job = $state.raw<CloneJob | null>(null)
  /** Tampilkan progres clone, bukan halaman persiapan. */
  showJob = $state(false)

  private subscribed = false

  running = $derived(this.job?.status === 'running')
  selectedKb = $derived(
    (this.scan?.items ?? [])
      .filter((i) => this.selected.includes(i.id))
      .reduce((sum, i) => sum + (i.sizeKb ?? 0), 0)
  )

  /** Masalah kecocokan server lama dan baru. `danger` memblokir clone. */
  checks = $derived.by<CloneCheck[]>(() => {
    const scan = this.scan
    const target = this.target
    if (!scan || !target) return []
    const list: CloneCheck[] = []
    if (scan.os.arch && target.os.arch && scan.os.arch !== target.os.arch)
      list.push({
        tone: 'danger',
        text: `Arsitektur berbeda (${scan.os.arch} → ${target.os.arch}). Program dan paket tidak bisa dipindah ke arsitektur lain.`
      })
    if (scan.os.id !== target.os.id)
      list.push({
        tone: 'danger',
        text: `Sistem operasi berbeda (${scan.os.pretty} → ${target.os.pretty}). Pasang ${scan.os.pretty} di server baru supaya paket dan konfigurasi cocok.`
      })
    else if (scan.os.version !== target.os.version)
      list.push({
        tone: 'warning',
        text: `Versi berbeda (${scan.os.pretty} → ${target.os.pretty}). Sebagian paket bisa berganti nama atau versi (misalnya PHP atau PostgreSQL); yang tidak tersedia dilewati dan dilaporkan. Paling aman memakai versi yang sama.`
      })
    if (this.selectedKb > target.freeKb)
      list.push({
        tone: 'danger',
        text: `Ruang disk server baru tidak cukup: perlu sekitar ${formatKb(this.selectedKb)}, tersedia ${formatKb(target.freeKb)}.`
      })
    if (target.existingData.length)
      list.push({
        tone: 'warning',
        text: `Server baru sudah berisi data (${target.existingData.join(', ')}). File dengan nama sama akan ditimpa isi server lama.`
      })
    if (target.manualPackages > 60)
      list.push({
        tone: 'warning',
        text: `Server baru tampaknya sudah dipakai (${target.manualPackages} paket dipasang manual). Clone paling aman ke server yang masih kosong.`
      })
    return list
  })

  blocked = $derived(
    !this.scan ||
      !this.target ||
      this.selected.length === 0 ||
      this.sourceId === this.targetId ||
      this.checks.some((c) => c.tone === 'danger')
  )

  async init(): Promise<void> {
    if (!this.subscribed) {
      this.subscribed = true
      api.clone.onProgress((job) => {
        this.job = job
      })
    }
    const job = await api.clone.current()
    if (job) {
      this.job = job
      if (job.status === 'running') this.showJob = true
    }
  }

  /** Pindai server lama dan periksa server baru bersamaan. */
  async prepare(): Promise<void> {
    if (!this.sourceId || !this.targetId) return
    this.scanning = true
    this.scanError = null
    this.targetError = null
    const [scan, target] = await Promise.allSettled([
      api.clone.scan(this.sourceId),
      api.clone.checkTarget(this.targetId)
    ])
    this.scanning = false
    if (scan.status === 'fulfilled') {
      this.scan = scan.value
      this.selected = scan.value.items.filter((i) => i.selected).map((i) => i.id)
    } else {
      this.scan = null
      this.scanError = (scan.reason as Error).message
    }
    if (target.status === 'fulfilled') this.target = target.value
    else {
      this.target = null
      this.targetError = (target.reason as Error).message
    }
  }

  toggle(id: string, on: boolean): void {
    this.selected = on
      ? [...new Set([...this.selected, id])]
      : this.selected.filter((s) => s !== id)
  }

  setHosts(sourceId: string, targetId: string): void {
    if (sourceId !== this.sourceId) {
      this.sourceId = sourceId
      this.scan = null
      this.scanError = null
    }
    if (targetId !== this.targetId) {
      this.targetId = targetId
      this.target = null
      this.targetError = null
    }
  }

  async start(): Promise<void> {
    this.job = await api.clone.start({
      sourceId: this.sourceId,
      targetId: this.targetId,
      items: [...this.selected],
      stopContainers: this.stopContainers
    })
    this.showJob = true
  }

  cancel(): Promise<void> {
    return api.clone.cancel()
  }
}

export const clone = new CloneStore()
