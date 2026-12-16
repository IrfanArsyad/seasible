import type {
  AiApprovalMode,
  AiEvent,
  AiImage,
  AiMessage,
  AiToolStatus,
  AiUsage
} from '@shared/types'
import { toMessage } from '@shared/errors'
import { describeWorkflow } from '@shared/workflow-layout'
import { api } from '../api/client'
import { NAV_SECTIONS } from '../components/layout/nav'
import { playbooks } from './playbooks.svelte'
import { router } from './router.svelte'
import { runs } from './runs.svelte'
import { workflows } from './workflows.svelte'

export type AiEntry =
  | { id: string; kind: 'user'; text: string; images?: AiImage[] }
  | { id: string; kind: 'assistant'; text: string; meta?: TurnMeta }
  | { id: string; kind: 'error'; text: string }
  | {
      id: string
      kind: 'tool'
      callId: string
      name: string
      summary: string
      status: AiToolStatus
      runId?: string
      workflowId?: string
      playbook?: string
    }
  | {
      id: string
      kind: 'approval'
      approvalId: string
      title: string
      command: string
      target: string
      asRoot: boolean
      reason: string
      state: 'pending' | 'allowed' | 'denied'
      /** Disetujui otomatis oleh mode Otomatis. */
      auto?: boolean
    }

/** Ringkasan satu giliran: token dan lama menjawab. */
export interface TurnMeta {
  inputTokens: number
  outputTokens: number
  costUsd?: number
  seconds: number
}

/** Total pemakaian token satu percakapan. */
export interface ConversationUsage {
  provider: AiUsage['provider']
  model?: string
  inputTokens: number
  outputTokens: number
  cachedTokens: number
  costUsd: number
  /** Jumlah panggilan model. */
  calls: number
  /** Ukuran konteks panggilan terakhir: seberapa penuh jendela konteks. */
  contextTokens: number
  contextWindow?: number
}

const MODE_KEY = 'seasible.ai.mode'

const newId = (): string => crypto.randomUUID()

/**
 * Percakapan dengan asisten AI. Disimpan di store supaya tidak hilang saat pindah halaman.
 * `messages` dikirim ke model; `entries` untuk tampilan (termasuk aksi dan permintaan izin).
 */
class AiStore {
  entries = $state<AiEntry[]>([])
  busy = $state(false)
  /** Panel asisten di sisi kanan, bisa dibuka dari halaman mana pun. */
  panelOpen = $state(false)
  /** Manual: setiap perintah menunggu izin. Otomatis: yang tidak berisiko langsung jalan. */
  mode = $state<AiApprovalMode>(localStorage.getItem(MODE_KEY) === 'auto' ? 'auto' : 'manual')
  usage = $state<ConversationUsage | null>(null)

  /** Token giliran yang sedang berjalan, ditempel ke jawaban terakhir saat selesai. */
  private turn = { inputTokens: 0, outputTokens: 0, costUsd: 0 }

  private messages: AiMessage[] = []
  private chatId = newId()
  private connected = false

  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    const off = api.ai.onEvent((event) => this.handle(event))
    return () => {
      off()
      this.connected = false
    }
  }

  async send(text: string, images: AiImage[] = []): Promise<void> {
    const typed = text.trim()
    if ((!typed && !images.length) || this.busy) return
    const content = typed || 'Lihat gambar terlampir.'
    // Salinan biasa (bukan proxy $state) supaya bisa dikirim lewat IPC.
    images = images.map(({ mediaType, data }) => ({ mediaType, data }))
    this.entries.push({
      id: newId(),
      kind: 'user',
      text: typed,
      ...(images.length ? { images } : {})
    })
    this.messages.push({ role: 'user', content, ...(images.length ? { images } : {}) })
    this.busy = true
    const chatId = this.chatId
    const started = performance.now()
    this.turn = { inputTokens: 0, outputTokens: 0, costUsd: 0 }
    try {
      const result = await api.ai.chat(chatId, this.messages, screenContext(), this.mode)
      if (chatId === this.chatId) this.messages = result
    } catch (error) {
      if (chatId === this.chatId) {
        this.entries.push({ id: newId(), kind: 'error', text: toMessage(error) })
        // Buang pesan terakhir supaya bisa dikirim ulang tanpa duplikat.
        this.messages.pop()
      }
    } finally {
      if (chatId === this.chatId) {
        this.busy = false
        this.closePending()
        this.finishTurn(started)
      }
    }
  }

  async stop(): Promise<void> {
    await api.ai.cancel(this.chatId).catch(() => undefined)
  }

  /** `autoAfter`: izinkan lalu pindah ke mode Otomatis, berlaku juga untuk sisa giliran ini. */
  async answer(
    entry: Extract<AiEntry, { kind: 'approval' }>,
    allowed: boolean,
    autoAfter = false
  ): Promise<void> {
    entry.state = allowed ? 'allowed' : 'denied'
    if (allowed && autoAfter) this.setMode('auto')
    await api.ai.approve(entry.approvalId, allowed, allowed && autoAfter)
  }

  setMode(mode: AiApprovalMode): void {
    this.mode = mode
    localStorage.setItem(MODE_KEY, mode)
  }

  togglePanel(): void {
    this.panelOpen = !this.panelOpen
  }

  /** Buka panel dan langsung kirim pertanyaan, misalnya dari tombol "Tanya AI". */
  ask(text: string): void {
    if (router.current !== 'assistant') this.panelOpen = true
    void this.send(text)
  }

  reset(): void {
    void this.stop()
    this.chatId = newId()
    this.messages = []
    this.entries = []
    this.busy = false
    this.usage = null
  }

  private finishTurn(started: number): void {
    const last = this.entries.findLast((e) => e.kind === 'assistant' || e.kind === 'user')
    if (last?.kind !== 'assistant') return
    last.meta = { ...this.turnTokens(), seconds: (performance.now() - started) / 1000 }
  }

  private addUsage(usage: AiUsage): void {
    this.turn.inputTokens += usage.inputTokens
    this.turn.outputTokens += usage.outputTokens
    this.turn.costUsd += usage.costUsd ?? 0
    const total = this.usage
    this.usage = {
      provider: usage.provider,
      model: usage.model ?? total?.model,
      inputTokens: (total?.inputTokens ?? 0) + usage.inputTokens,
      outputTokens: (total?.outputTokens ?? 0) + usage.outputTokens,
      cachedTokens: (total?.cachedTokens ?? 0) + (usage.cachedTokens ?? 0),
      costUsd: (total?.costUsd ?? 0) + (usage.costUsd ?? 0),
      calls: (total?.calls ?? 0) + 1,
      contextTokens: usage.inputTokens + usage.outputTokens,
      contextWindow: usage.contextWindow ?? total?.contextWindow
    }
    // Event token bisa tiba sesudah giliran ditutup: perbarui ringkasan jawaban terakhir.
    if (!this.busy) {
      const last = this.entries.findLast((e) => e.kind === 'assistant')
      if (last?.kind === 'assistant' && last.meta)
        last.meta = { ...last.meta, ...this.turnTokens() }
    }
  }

  private turnTokens(): Omit<TurnMeta, 'seconds'> {
    return {
      inputTokens: this.turn.inputTokens,
      outputTokens: this.turn.outputTokens,
      costUsd: this.turn.costUsd || undefined
    }
  }

  private handle(event: AiEvent): void {
    if (event.chatId !== this.chatId) return
    switch (event.type) {
      case 'delta': {
        const last = this.entries.at(-1)
        if (last?.kind === 'assistant') last.text += event.text
        else this.entries.push({ id: newId(), kind: 'assistant', text: event.text })
        break
      }
      case 'tool': {
        const existing = this.entries.find(
          (e): e is Extract<AiEntry, { kind: 'tool' }> =>
            e.kind === 'tool' && e.callId === event.callId
        )
        if (existing) {
          existing.status = event.status
          existing.summary = event.summary
          existing.runId = event.runId ?? existing.runId
          existing.workflowId = event.workflowId ?? existing.workflowId
          existing.playbook = event.playbook ?? existing.playbook
        } else {
          this.entries.push({
            id: newId(),
            kind: 'tool',
            callId: event.callId,
            name: event.name,
            summary: event.summary,
            status: event.status,
            runId: event.runId,
            workflowId: event.workflowId,
            playbook: event.playbook
          })
        }
        if (event.name === 'save_workflow' && event.status === 'done' && event.workflowId)
          void workflowSaved(event.workflowId)
        if (event.name === 'save_playbook' && event.status === 'done' && event.playbook)
          void playbooks.changedOutside(event.playbook)
        break
      }
      case 'approval':
        this.entries.push({
          id: newId(),
          kind: 'approval',
          approvalId: event.approvalId,
          title: event.title,
          command: event.command,
          target: event.target,
          asRoot: event.asRoot,
          reason: event.reason,
          state: event.auto ? 'allowed' : 'pending',
          ...(event.auto ? { auto: true } : {})
        })
        break
      case 'usage':
        this.addUsage(event.usage)
        break
    }
  }

  /** Permintaan izin yang belum dijawab saat giliran selesai (misalnya dihentikan) dianggap ditolak. */
  private closePending(): void {
    for (const entry of this.entries) {
      if (entry.kind === 'approval' && entry.state === 'pending') entry.state = 'denied'
      if (entry.kind === 'tool' && entry.status === 'running') entry.status = 'error'
    }
  }
}

/** Workflow dari AI: segarkan daftar, dan muat ulang canvas bila sedang dibuka tanpa perubahan. */
async function workflowSaved(id: string): Promise<void> {
  await workflows.loadList().catch(() => undefined)
  if (workflows.currentId === id && !workflows.dirty)
    await workflows.open(id).catch(() => undefined)
}

/** Apa yang sedang dilihat pengguna, supaya pertanyaan seperti "ini kenapa?" bisa dijawab. */
function screenContext(): string {
  const page = NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.id === router.current)
  const parts = [`halaman "${page?.label ?? router.current}"`]

  if (router.current === 'workflow') {
    const input = workflows.toInput()
    const flows = describeWorkflow(input)
      .map(
        (flow) =>
          `${flow.target || 'semua server'}: ${flow.steps.map((s) => `${s.label} [${s.recipeId}]`).join(' -> ') || '(belum ada langkah)'}`
      )
      .join('; ')
    parts.push(
      `workflow terbuka "${input.name}"${input.id ? ` (workflow_id ${input.id})` : ' (belum disimpan)'}${workflows.dirty ? ' dengan perubahan yang belum disimpan' : ''}, isi: ${flows || 'kosong'}`
    )
  }
  if (router.current === 'runs' && runs.selected) {
    const run = runs.selected
    parts.push(`run terpilih id ${run.id} "${run.label ?? run.playbook}" berstatus ${run.status}`)
  }
  return parts.join(', ')
}

export const ai = new AiStore()
