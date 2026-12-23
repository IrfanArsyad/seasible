import { dockerNote } from '@shared/clone-db'
import { tk, translate, type TranslateParams } from '@shared/i18n'
import type {
  CloneAgent,
  CloneAgentStatus,
  CloneDbChoice,
  CloneDbMode,
  CloneDecision,
  CloneJob,
  ClonePlan,
  CloneScan,
  CloneTarget
} from '@shared/types'
import { api } from '../api/client'
import { formatKb } from '../utils/format'

/** Siapa yang mengerjakan clone: AI (Claude Code/Codex) atau manual dengan centang sendiri. */
export type CloneWorker = CloneAgent | 'manual'

const WORKER_KEY = 'seasible.clone.worker'

/** Satu database di container: pilihan pengguna, keterangan default, dan saran AI. */
export interface CloneDbRow {
  container: string
  mode: CloneDbMode
  /** Apa yang terjadi bila tetap di Docker atau pindah ke database server. */
  note: string
  advice?: CloneDbChoice
}

export interface CloneCheck {
  tone: 'danger' | 'warning'
  /** Kunci terjemahan dan parameternya; tampilkan dengan `t(key, params)`. */
  key: string
  params: TranslateParams
  /** Teks bahasa Indonesia, untuk konteks Asisten AI. */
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

  worker = $state<CloneWorker>((localStorage.getItem(WORKER_KEY) as CloneWorker | null) ?? 'claude')
  agents = $state.raw<CloneAgentStatus[]>([])
  agentsLoaded = $state(false)
  plan = $state.raw<ClonePlan | null>(null)
  planning = $state(false)
  /** Analisis AI yang sedang ditulis, dialirkan selama rencana disusun. */
  planText = $state('')
  planError = $state<string | null>(null)
  /** Permintaan tambahan untuk AI saat menyusun ulang rencana. */
  instructions = $state('')
  excludes = $state<string[]>([])
  /** Perintah AI (persiapan/penyesuaian) yang dicentang. */
  commandIds = $state<string[]>([])
  /** AI boleh langsung menjalankan perbaikan tanpa bertanya. */
  autoFix = $state(false)
  /** Pilihan pengguna untuk database di container. Tidak ada: tetap di Docker seperti server lama. */
  dbModes = $state<Record<string, CloneDbMode>>({})

  private subscribed = false

  useAi = $derived(this.worker !== 'manual')
  agentStatus = $derived(this.agents.find((a) => a.agent === this.worker) ?? null)
  agentLabel = $derived(
    this.worker === 'manual'
      ? 'Manual'
      : (this.agentStatus?.label ?? (this.worker === 'claude' ? 'Claude Code' : 'Codex'))
  )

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
    const add = (tone: CloneCheck['tone'], key: string, params: TranslateParams): void => {
      list.push({ tone, key, params, text: translate('id', key, params) })
    }
    const os = { from: scan.os.pretty, to: target.os.pretty }
    if (scan.os.arch && target.os.arch && scan.os.arch !== target.os.arch)
      add(
        'danger',
        tk(
          'Arsitektur berbeda ({from} → {to}). Program dan paket tidak bisa dipindah ke arsitektur lain.'
        ),
        { from: scan.os.arch, to: target.os.arch }
      )
    if (scan.os.id !== target.os.id)
      add(
        'danger',
        tk(
          'Sistem operasi berbeda ({from} → {to}). Pasang {from} di server baru supaya paket dan konfigurasi cocok.'
        ),
        os
      )
    else if (scan.os.version !== target.os.version)
      add(
        'warning',
        tk(
          'Versi berbeda ({from} → {to}). Sebagian paket bisa berganti nama atau versi (misalnya PHP atau PostgreSQL); yang tidak tersedia dilewati dan dilaporkan. Paling aman memakai versi yang sama.'
        ),
        os
      )
    if (this.selectedKb > target.freeKb)
      add(
        'danger',
        tk('Ruang disk server baru tidak cukup: perlu sekitar {need}, tersedia {free}.'),
        { need: formatKb(this.selectedKb), free: formatKb(target.freeKb) }
      )
    if (target.existingData.length)
      add(
        'warning',
        tk(
          'Server baru sudah berisi data ({list}). File dengan nama sama akan ditimpa isi server lama.'
        ),
        { list: target.existingData.join(', ') }
      )
    if (target.manualPackages > 60)
      add(
        'warning',
        tk(
          'Server baru tampaknya sudah dipakai ({n} paket dipasang manual). Clone paling aman ke server yang masih kosong.'
        ),
        { n: target.manualPackages }
      )
    return list
  })

  blocked = $derived(
    !this.scan ||
      !this.target ||
      this.selected.length === 0 ||
      this.sourceId === this.targetId ||
      this.checks.some((c) => c.tone === 'danger') ||
      (this.useAi && (this.planning || !this.plan))
  )

  /** Database di container: default tetap di Docker, pengguna yang memutuskan; AI memberi saran. */
  dbChoices = $derived.by<CloneDbRow[]>(() =>
    (this.scan?.dbContainers ?? []).map((c) => ({
      container: c.name,
      mode: this.dbModes[c.name] === 'native' && c.running ? 'native' : 'docker',
      note: dockerNote(c, this.target),
      advice: this.useAi ? this.plan?.dbChoices.find((d) => d.container === c.name) : undefined
    }))
  )

  setDbMode(container: string, mode: CloneDbMode): void {
    this.dbModes = { ...this.dbModes, [container]: mode }
  }

  decision(itemId: string): CloneDecision | null {
    return this.plan?.decisions.find((d) => d.itemId === itemId) ?? null
  }

  async init(): Promise<void> {
    if (!this.subscribed) {
      this.subscribed = true
      api.clone.onProgress((job) => {
        this.job = job
      })
      api.clone.onPlanText(({ text }) => {
        if (this.planning) this.planText += text
      })
    }
    void this.loadAgents()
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
    this.plan = null
    this.planError = null
    this.dbModes = {}
    if (this.useAi && this.scan && this.target && this.agentStatus?.ok !== false)
      await this.makePlan()
  }

  async loadAgents(): Promise<void> {
    try {
      this.agents = await api.clone.agents()
    } finally {
      this.agentsLoaded = true
    }
    // Pilihan tersimpan tidak siap: pindah ke AI lain yang siap, atau manual.
    if (this.worker !== 'manual' && !this.agentStatus?.ok) {
      const ready = this.agents.find((a) => a.ok)
      this.setWorker(ready ? ready.agent : 'manual', false)
    }
  }

  setWorker(worker: CloneWorker, remember = true): void {
    this.worker = worker
    if (remember) localStorage.setItem(WORKER_KEY, worker)
    if (worker === 'manual') {
      this.cancelPlan()
      this.plan = null
      this.planError = null
    }
  }

  /** AI membaca kedua server lalu menyusun rencana; pilihan di bawah mengikuti rencananya. */
  async makePlan(): Promise<void> {
    if (this.worker === 'manual' || !this.scan || !this.target) return
    this.planning = true
    this.planText = ''
    this.planError = null
    this.plan = null
    try {
      const plan = await api.clone.plan({
        sourceId: this.sourceId,
        targetId: this.targetId,
        agent: this.worker,
        instructions: this.instructions
      })
      this.plan = plan
      this.selected = plan.decisions.filter((d) => d.include).map((d) => d.itemId)
      this.excludes = [...plan.excludes]
      this.stopContainers = plan.stopContainers
      this.commandIds = [...plan.before, ...plan.after].map((c) => c.id)
    } catch (error) {
      this.planError = (error as Error).message
    } finally {
      this.planning = false
    }
  }

  cancelPlan(): void {
    if (this.planning) void api.clone.cancelPlan()
  }

  toggleCommand(id: string, on: boolean): void {
    this.commandIds = on
      ? [...new Set([...this.commandIds, id])]
      : this.commandIds.filter((c) => c !== id)
  }

  addExclude(pattern: string): void {
    const clean = pattern.trim().replace(/^\/+/, '')
    if (clean && !this.excludes.includes(clean)) this.excludes = [...this.excludes, clean]
  }

  removeExclude(pattern: string): void {
    this.excludes = this.excludes.filter((e) => e !== pattern)
  }

  /** Clone berhenti karena server baru kehilangan akses root (sudoers tertimpa clone versi lama). */
  noRoot = $derived(
    this.job?.status === 'failed' &&
      this.job.steps.some(
        (s) => s.status === 'failed' && /Butuh akses root|Root access required/.test(s.detail ?? '')
      )
  )
  /** Server baru yang dipilih tidak punya akses root saat diperiksa. */
  targetNoRoot = $derived(/Butuh akses root|Root access required/.test(this.targetError ?? ''))
  repairing = $state(false)

  /** Ulangi satu langkah; progres datang lewat onProgress. */
  async retryStep(stepId: string): Promise<void> {
    this.job = await api.clone.retryStep(stepId)
  }

  /** Pulihkan akses root server baru, lalu periksa ulang. */
  async repairAccess(
    sourceId: string,
    targetId: string
  ): Promise<{ message: string; log: string }> {
    this.repairing = true
    try {
      return await api.clone.repairAccess(sourceId, targetId)
    } finally {
      this.repairing = false
    }
  }

  approve(allowed: boolean): Promise<void> {
    const approval = this.job?.approval
    return approval ? api.clone.approve(approval.id, allowed) : Promise.resolve()
  }

  toggle(id: string, on: boolean): void {
    this.selected = on
      ? [...new Set([...this.selected, id])]
      : this.selected.filter((s) => s !== id)
  }

  setHosts(sourceId: string, targetId: string): void {
    if (sourceId !== this.sourceId || targetId !== this.targetId) {
      this.cancelPlan()
      this.plan = null
      this.planError = null
    }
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
    const plan = this.useAi ? this.plan : null
    this.job = await api.clone.start({
      sourceId: this.sourceId,
      targetId: this.targetId,
      items: [...this.selected],
      stopContainers: this.stopContainers,
      excludes: [...this.excludes],
      volumes: plan?.volumes ?? undefined,
      projects: plan?.projects ?? undefined,
      dbModes: Object.fromEntries(this.dbChoices.map((d) => [d.container, d.mode])),
      ai: plan
        ? { planId: plan.id, commands: [...this.commandIds], autoFix: this.autoFix }
        : undefined
    })
    this.showJob = true
  }

  cancel(): Promise<void> {
    return api.clone.cancel()
  }
}

export const clone = new CloneStore()
