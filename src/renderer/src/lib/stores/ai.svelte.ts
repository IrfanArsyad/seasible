import type {
  AiApprovalMode,
  AiChatSummary,
  AiDocument,
  AiEvent,
  AiImage,
  AiMessage,
  AiPlanItem,
  AiToolStatus,
  AiUsage
} from '@shared/types'
import { toMessage } from '@shared/errors'
import { tk } from '@shared/i18n'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { screenContext } from './page-context.svelte'
import { cloudflare } from './cloudflare.svelte'
import { memory } from './memory.svelte'
import { mentions } from './mentions.svelte'
import { mentionContext } from '../utils/mentions'
import { playbooks } from './playbooks.svelte'
import { router } from './router.svelte'
import { skills } from './skills.svelte'
import { workflows } from './workflows.svelte'

export type AiEntry =
  /** `msgIndex`: posisi pesan ini di `messages`, untuk edit/ulangi dari titik ini. */
  | { id: string; kind: 'user'; text: string; images?: AiImage[]; msgIndex?: number; at?: string }
  | {
      id: string
      kind: 'assistant'
      text: string
      meta?: TurnMeta
      /** File yang dibuat pengguna dari jawaban ini lewat tombol "Jadikan file". */
      documents?: AiDocument[]
    }
  | { id: string; kind: 'error'; text: string }
  /** Catatan kecil di alur percakapan, misalnya "Dihentikan". */
  | { id: string; kind: 'notice'; text: string }
  /** Rencana kerja asisten; diperbarui di tempat selama satu giliran. */
  | { id: string; kind: 'plan'; items: AiPlanItem[] }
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
      /** Dokumen buatan asisten (create_document), tampil sebagai kartu file. */
      document?: AiDocument
      /** Waktu mulai dan selesai (ms), untuk menampilkan lama proses. */
      startedAt?: number
      endedAt?: number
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
/** Percakapan yang terakhir dibuka, dilanjutkan saat aplikasi dibuka lagi. */
const CURRENT_KEY = 'seasible.ai.current'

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
  /** Kotak tulis dipakai bersama panel samping dan halaman penuh. */
  draft = $state('')
  attachments = $state<AiImage[]>([])
  /** Riwayat percakapan, terbaru dulu. */
  history = $state<AiChatSummary[]>([])
  /** Kapan giliran yang sedang berjalan dimulai (untuk penghitung "Berpikir… N dtk"). */
  turnStartedAt = $state<number | null>(null)
  /** Waktu event terakhir dari asisten, untuk tahu kapan layar diam (misalnya menyusun tool). */
  lastActivity = $state(0)
  /** Id percakapan yang sedang tampil. */
  currentId = $state(newId())

  /** Token giliran yang sedang berjalan, ditempel ke jawaban terakhir saat selesai. */
  private turn = { inputTokens: 0, outputTokens: 0, costUsd: 0 }

  private messages: AiMessage[] = []
  private createdAt = new Date().toISOString()
  private stopping = false
  private connected = false

  private get chatId(): string {
    return this.currentId
  }

  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    void this.restore()
    const off = api.ai.onEvent((event) => this.handle(event))
    return () => {
      off()
      this.connected = false
    }
  }

  async send(text: string, images: AiImage[] = []): Promise<void> {
    const typed = text.trim()
    if ((!typed && !images.length) || this.busy) return
    // Rujukan "@server" dan lainnya: data dari aplikasi ditempel untuk AI, tidak tampil di chat.
    const refs = typed ? mentionContext(typed, mentions.options) : ''
    const content = (typed || t('Lihat gambar terlampir.')) + (refs ? `\n\n${refs}` : '')
    // Salinan biasa (bukan proxy $state) supaya bisa dikirim lewat IPC.
    images = images.map(({ mediaType, data }) => ({ mediaType, data }))
    this.entries.push({
      id: newId(),
      kind: 'user',
      text: typed,
      msgIndex: this.messages.length,
      at: new Date().toISOString(),
      ...(images.length ? { images } : {})
    })
    this.messages.push({ role: 'user', content, ...(images.length ? { images } : {}) })
    this.busy = true
    this.stopping = false
    const chatId = this.chatId
    const started = performance.now()
    this.turnStartedAt = Date.now()
    this.lastActivity = Date.now()
    this.turn = { inputTokens: 0, outputTokens: 0, costUsd: 0 }
    const entriesAtStart = this.entries.length
    void this.persist()
    try {
      const result = await api.ai.chat(chatId, this.messages, screenContext(), this.mode)
      if (chatId === this.chatId) this.messages = result
    } catch (error) {
      if (chatId === this.chatId) {
        if (this.stopping) {
          // Dihentikan: pertanyaan dan jawaban setengah jadi tetap jadi bagian percakapan.
          const partial = this.entries
            .slice(entriesAtStart)
            .filter((e) => e.kind === 'assistant')
            .map((e) => e.text)
            .join('\n\n')
            .trim()
          this.messages.push({
            role: 'assistant',
            content: partial
              ? `${partial}\n\n(dihentikan pengguna)`
              : '(dihentikan pengguna sebelum menjawab)'
          })
          // Disimpan dalam bahasa Indonesia, diterjemahkan saat ditampilkan.
          this.entries.push({ id: newId(), kind: 'notice', text: tk('Dihentikan') })
        } else {
          this.entries.push({ id: newId(), kind: 'error', text: toMessage(error) })
          // Buang pesan terakhir supaya bisa dikirim ulang tanpa duplikat.
          this.messages.pop()
        }
      }
    } finally {
      if (chatId === this.chatId) {
        this.busy = false
        this.turnStartedAt = null
        this.closePending()
        this.finishTurn(started)
        void this.persist()
      }
    }
  }

  async stop(): Promise<void> {
    if (this.busy) this.stopping = true
    await api.ai.cancel(this.chatId).catch(() => undefined)
  }

  /** Kirim isi kotak tulis (teks dan lampiran). */
  async submit(text = this.draft): Promise<void> {
    if (this.busy) return
    const images = text === this.draft ? this.attachments : []
    if (!text.trim() && !images.length) return
    if (text === this.draft) {
      this.draft = ''
      this.attachments = []
    }
    await this.send(text, images)
  }

  /**
   * Hapus pesan pengguna `entry` beserta semua sesudahnya, lalu kembalikan isinya. Dipakai untuk
   * edit dan ulangi jawaban.
   */
  private rewind(
    entry: Extract<AiEntry, { kind: 'user' }>
  ): { text: string; images: AiImage[] } | null {
    if (this.busy || entry.msgIndex === undefined) return null
    const at = this.entries.indexOf(entry)
    if (at < 0) return null
    this.entries = this.entries.slice(0, at)
    this.messages = this.messages.slice(0, entry.msgIndex)
    return { text: entry.text, images: entry.images ?? [] }
  }

  /** Taruh pesan kembali di kotak tulis untuk diubah; percakapan mundur ke sebelum pesan itu. */
  edit(entry: Extract<AiEntry, { kind: 'user' }>): void {
    const back = this.rewind(entry)
    if (!back) return
    this.draft = back.text
    this.attachments = back.images
    void this.persist()
  }

  /** Minta jawaban baru untuk pesan pengguna terakhir. */
  async retry(): Promise<void> {
    const last = this.lastUser()
    if (!last) return
    const back = this.rewind(last)
    if (back) await this.send(back.text || ' ', back.images)
  }

  lastUser(): Extract<AiEntry, { kind: 'user' }> | undefined {
    return this.entries.findLast((e): e is Extract<AiEntry, { kind: 'user' }> => e.kind === 'user')
  }

  /** Muat ulang daftar riwayat. */
  async loadHistory(): Promise<void> {
    this.history = await api.ai.historyList()
  }

  /** Buka percakapan dari riwayat. */
  async open(id: string): Promise<void> {
    if (this.busy || id === this.currentId) return
    const record = await api.ai.historyGet(id)
    if (!record) {
      this.history = this.history.filter((h) => h.id !== id)
      throw new Error(t('Percakapan ini tidak ditemukan lagi.'))
    }
    this.currentId = record.id
    this.createdAt = record.createdAt
    this.messages = record.messages
    this.entries = record.entries as AiEntry[]
    this.usage = (record.usage as ConversationUsage | null) ?? null
    this.closePending()
    localStorage.setItem(CURRENT_KEY, record.id)
  }

  async remove(id: string): Promise<void> {
    await api.ai.historyRemove(id)
    this.history = this.history.filter((h) => h.id !== id)
    if (id === this.currentId) this.reset()
  }

  /** Simpan percakapan yang sedang tampil ke riwayat. */
  /** Simpan percakapan ke riwayat (juga setelah kartu file ditambahkan ke jawaban). */
  async persist(): Promise<void> {
    const first = this.entries.find((e) => e.kind === 'user')
    if (!first) return
    const turns = this.entries.filter((e) => e.kind === 'user').length
    const title =
      (first.kind === 'user' && first.text.split('\n')[0].trim().slice(0, 80)) || t('Gambar')
    const record = {
      id: this.currentId,
      title,
      turns,
      createdAt: this.createdAt,
      updatedAt: new Date().toISOString(),
      messages: $state.snapshot(this.messages) as AiMessage[],
      entries: $state.snapshot(this.entries) as unknown[],
      usage: $state.snapshot(this.usage)
    }
    try {
      await api.ai.historySave(record)
      localStorage.setItem(CURRENT_KEY, record.id)
      const summary = { id: record.id, title, turns, updatedAt: record.updatedAt }
      this.history = [summary, ...this.history.filter((h) => h.id !== record.id)]
    } catch {
      // Gagal menyimpan riwayat tidak boleh mengganggu percakapan.
    }
  }

  /** Saat aplikasi dibuka: muat riwayat dan lanjutkan percakapan terakhir. */
  private async restore(): Promise<void> {
    try {
      await this.loadHistory()
      const id = localStorage.getItem(CURRENT_KEY)
      if (id && !this.entries.length && this.history.some((h) => h.id === id)) await this.open(id)
    } catch {
      // Riwayat tidak terbaca: mulai dengan percakapan kosong.
    }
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

  /**
   * Mulai percakapan baru untuk topik terpisah (misalnya diagnosa dari notifikasi), supaya
   * tidak membawa konteks percakapan lain. Percakapan yang sedang berjalan tidak diganggu.
   */
  askNew(text: string): void {
    if (!this.busy && this.entries.length) this.reset()
    this.ask(text)
  }

  /** Buka panel dan langsung kirim pertanyaan, misalnya dari tombol "Tanya AI". */
  ask(text: string): void {
    if (router.current !== 'assistant') this.panelOpen = true
    void this.send(text)
  }

  reset(): void {
    void this.stop()
    this.currentId = newId()
    this.createdAt = new Date().toISOString()
    this.messages = []
    this.entries = []
    this.busy = false
    this.turnStartedAt = null
    this.usage = null
    localStorage.removeItem(CURRENT_KEY)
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
    this.lastActivity = Date.now()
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
          if (event.status === 'running') existing.startedAt ??= Date.now()
          else if (existing.status === 'running') existing.endedAt = Date.now()
          existing.status = event.status
          existing.summary = event.summary
          existing.runId = event.runId ?? existing.runId
          existing.workflowId = event.workflowId ?? existing.workflowId
          existing.playbook = event.playbook ?? existing.playbook
          existing.document = event.document ?? existing.document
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
            playbook: event.playbook,
            document: event.document,
            ...(event.status === 'running' ? { startedAt: Date.now() } : {})
          })
        }
        // Asisten mengubah memori atau skill: segarkan jumlah di tombol Memori dan Skill.
        if (event.status === 'done' && (event.name === 'remember' || event.name === 'forget'))
          void memory.load().catch(() => undefined)
        if (event.status === 'done' && event.name === 'save_skill')
          void skills.load().catch(() => undefined)
        if (event.name === 'save_workflow' && event.status === 'done' && event.workflowId)
          void workflowSaved(event.workflowId)
        if (event.name === 'save_playbook' && event.status === 'done' && event.playbook)
          void playbooks.changedOutside(event.playbook)
        // AI mengubah Cloudflare: segarkan halaman Cloudflare supaya langsung terlihat.
        if (
          event.name.startsWith('cloudflare_') &&
          !['cloudflare_overview', 'cloudflare_dns_list'].includes(event.name) &&
          event.status === 'done' &&
          cloudflare.status?.connected
        )
          void cloudflare.refresh().catch(() => undefined)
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
      case 'plan': {
        // Satu kartu rencana per giliran: perbarui yang sudah ada sejak pesan pengguna terakhir.
        const lastUser = this.entries.findLastIndex((e) => e.kind === 'user')
        const existing = this.entries.findLast(
          (e, i): e is Extract<AiEntry, { kind: 'plan' }> => i > lastUser && e.kind === 'plan'
        )
        if (existing) existing.items = event.items
        else this.entries.push({ id: newId(), kind: 'plan', items: event.items })
        break
      }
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

export const ai = new AiStore()
