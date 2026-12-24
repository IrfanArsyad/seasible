import { randomUUID } from 'node:crypto'
import { posix } from 'node:path'
import { dangerReason } from '@shared/dangerous-command'
import { ALL_HOSTS } from '@shared/host-pattern'
import { findHardcodedSecrets, redactHardcodedSecrets } from '@shared/env-vars'
import { PLAYBOOK_FILENAME } from '@shared/validation'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type {
  AiApprovalMode,
  AiEvent,
  AiMessage,
  AiModelList,
  AiSettings,
  AiTestResult,
  AiToolCall,
  AiUsage,
  RecipeOptionValue,
  WorkflowInput
} from '@shared/types'
import {
  describeWorkflow,
  layoutWorkflow,
  withTarget,
  type WorkflowPlan
} from '@shared/workflow-layout'
import { checkCli, completeWithClaude, completeWithCodex, SessionLostError } from '../ai/cli'
import { cleanMessages, numberImages } from '../ai/images'
import { CLAUDE_MODELS, codexModels } from '../ai/models'
import { renderTranscript, toolInstructions, ToolCallStream } from '../ai/text-tools'
import { signature, withImageParts, withPageContext } from '../ai/messages'
import { playbookProblem } from '../ai/playbook-check'
import { commandOf, planItems, SERVER_FACTS, summarizeMetrics } from '../ai/tool-helpers'
import { checkUrl, forbiddenPath } from '../ai/diagnostics'
import { runCloudflareTool } from '../ai/cloudflare-tools'
import { clipOutput, MAX_TOOL_OUTPUT } from '../ai/output'
import { KNOWLEDGE_TOOLS, runKnowledgeTool } from '../ai/knowledge-tools'
import { runServerTool } from '../ai/server-tools'
import { listLocalFiles } from '../ai/local-files'
import { CLOUDFLARE_OFF, CLOUDFLARE_PROMPT, SYSTEM_PROMPT } from '../ai/prompt'
import { TOOLS, TOOLS_NO_CLOUDFLARE } from '../ai/tool-definitions'
import type { HostConnector } from '../ssh/host-connector'
import { isReadOnlyCommand } from '../ai/readonly'
import { recipeCatalog } from '../provisioning/composer'
import type { EventBus } from '../app/event-bus'
import type { CloudflareService } from './cloudflare.service'
import type { CommandService } from './command.service'
import type { EnvironmentService } from './environment.service'
import type { InventoryService } from './inventory.service'
import type { MemoryService } from './memory.service'
import { actionTargets, LOGGED_TOOLS, type ActionLogService } from './action-log.service'
import type { DocumentService } from './document.service'
import type { MonitoringService } from './monitoring.service'
import type { PlaybookService } from './playbook.service'
import type { SkillService } from './skill.service'
import type { RunService } from './run.service'
import type { SettingsService } from './settings.service'
import type { WorkflowService } from './workflow.service'
import { t } from '../app/locale'

/** Batas langkah tool dalam satu giliran; tugas sysadmin sering butuh puluhan perintah. */
const MAX_STEPS = 40
const MAX_PLAYBOOK_READ = 20_000
/**
 * Sesi Claude Code yang konteksnya melewati batas ini tidak dilanjutkan: sesi baru dimulai
 * dengan transkrip yang dipadatkan (hasil tool lama dipotong), supaya tiap langkah tetap murah.
 */
const COMPACT_AT_TOKENS = 100_000

interface Chat {
  controller: AbortController
  mode: AiApprovalMode
}

/** Sesi Claude Code milik satu percakapan: pesan yang sudah ada di sesi tidak dikirim ulang. */
interface CliSession {
  id: string
  /** Jumlah pesan (termasuk jawaban terakhir) yang sudah tercatat di sesi. */
  covered: number
  /** Sidik pesan-pesan itu, untuk tahu riwayat tidak diedit atau diulang. */
  signature: string
  /** Prompt sistem saat sesi dibuat; dipakai ulang supaya cache tidak pecah saat memori bertambah. */
  system: string
  /** Ukuran konteks panggilan terakhir. */
  contextTokens: number
  /** Biaya kumulatif sesi menurut CLI. */
  costUsd: number
}

interface PendingApproval {
  chatId: string
  resolve: (allowed: boolean) => void
}

type ToolBase = { chatId: string; type: 'tool'; callId: string; name: string }

/** Satu potongan stream chat completions (Server-Sent Events). */
interface StreamChunk {
  choices?: {
    delta?: {
      content?: string | null
      tool_calls?: {
        index: number
        id?: string
        function?: { name?: string; arguments?: string }
      }[]
    }
  }[]
  error?: { message?: string }
  /** Chunk terakhir bila `stream_options.include_usage` aktif. */
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number }
  } | null
}

/**
 * Asisten AI lewat API yang kompatibel OpenAI (misalnya 9router di localhost:20128/v1).
 * Model boleh membaca data Seasible sendiri; perintah ke server selalu menunggu persetujuan.
 */
export class AiService {
  private readonly chats = new Map<string, Chat>()
  private readonly approvals = new Map<string, PendingApproval>()
  private readonly sessions = new Map<string, CliSession>()

  constructor(
    private readonly deps: {
      workflows: WorkflowService
      settings: SettingsService
      inventory: InventoryService
      monitoring: MonitoringService
      runs: RunService
      commands: CommandService
      playbooks: PlaybookService
      environments: EnvironmentService
      skills: SkillService
      cloudflare: CloudflareService
      memory: MemoryService
      actions: ActionLogService
      connector: HostConnector
      documents: DocumentService
      /** Folder di komputer ini yang tidak boleh dibuka atau diunggah asisten. */
      privateDirs?: string[]
      events: EventBus
    }
  ) {}

  /** Cek provider yang dipilih: CLI terpasang dan login, atau alamat API dan daftar model. */
  async test(): Promise<AiTestResult> {
    const { provider, baseUrl } = (await this.deps.settings.getSettings()).ai
    if (provider !== 'router') {
      const status = await checkCli(provider)
      return { ...status, models: [] }
    }
    try {
      const res = await fetch(`${baseUrl}/models`, {
        headers: await this.headers(),
        signal: AbortSignal.timeout(10_000)
      })
      if (!res.ok) {
        return {
          ok: false,
          message: `${t('{url} menjawab {status}.', { url: baseUrl, status: res.status })} ${res.status === 401 ? t('API key salah atau belum diisi.') : await res.text().then((body) => body.slice(0, 200))}`,
          models: []
        }
      }
      const data = (await res.json()) as { data?: { id: string }[] }
      const models = (data.data ?? []).map((m) => m.id).sort()
      return {
        ok: true,
        message: models.length
          ? t('Terhubung. {n} model tersedia.', { n: models.length })
          : t('Terhubung, tetapi belum ada model.'),
        models
      }
    } catch (error) {
      return {
        ok: false,
        message: t('Tidak bisa menghubungi {url}: {error}. Pastikan 9router sudah berjalan.', {
          url: baseUrl,
          error: toMessage(error)
        }),
        models: []
      }
    }
  }

  /** Model yang bisa dipilih untuk provider aktif, beserta model yang sedang dipakai. */
  async models(): Promise<AiModelList> {
    const ai = (await this.deps.settings.getSettings()).ai
    if (ai.provider === 'claude') {
      return { provider: 'claude', models: CLAUDE_MODELS, current: ai.claudeModel }
    }
    if (ai.provider === 'codex') {
      const models = await codexModels()
      return {
        provider: 'codex',
        models,
        current: ai.codexModel || models[0]?.value || '',
        error: models.length
          ? undefined
          : t('Daftar model Codex belum ada. Jalankan Codex sekali atau ketik nama modelnya.')
      }
    }
    const result = await this.test()
    return {
      provider: 'router',
      models: result.models.map((id) => ({ value: id, label: id })),
      current: ai.model,
      error: result.ok ? undefined : result.message
    }
  }

  /**
   * Satu giliran asisten: kirim percakapan, jalankan tools yang diminta model, ulangi sampai
   * model selesai menjawab. Teks dialirkan lewat event; percakapan lengkap dikembalikan.
   */
  async chat(
    chatId: string,
    history: AiMessage[],
    context = '',
    mode: AiApprovalMode = 'manual'
  ): Promise<AiMessage[]> {
    const { ai } = await this.deps.settings.getSettings()
    if (ai.provider === 'router' && !ai.model) {
      throw new Error(t('Pilih model AI dulu di Settings, bagian Asisten AI.'))
    }

    this.cancel(chatId)
    const controller = new AbortController()
    this.chats.set(chatId, { controller, mode })
    const messages: AiMessage[] = cleanMessages(history)
    context = `${context}${await this.mentionedMemory(messages)}`

    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const reply = await this.complete(chatId, ai, messages, context, controller.signal)
        messages.push(reply)
        if (!reply.tool_calls?.length) return messages

        for (const call of reply.tool_calls) {
          if (controller.signal.aborted) break
          const content = await this.runTool(chatId, call, controller.signal)
          messages.push({ role: 'tool', tool_call_id: call.id, content })
        }
        if (controller.signal.aborted) break
      }
      if (!controller.signal.aborted) {
        messages.push({
          role: 'assistant',
          content: t(
            'Saya berhenti di sini supaya tidak berputar terlalu lama. Mau saya lanjutkan?'
          )
        })
      }
      return messages
    } finally {
      this.chats.delete(chatId)
    }
  }

  cancel(chatId: string): void {
    this.chats.get(chatId)?.controller.abort()
    this.chats.delete(chatId)
  }

  approve(approvalId: string, allowed: boolean, autoAfter = false): void {
    const pending = this.approvals.get(approvalId)
    const chat = pending && this.chats.get(pending.chatId)
    if (chat && allowed && autoAfter) chat.mode = 'auto'
    pending?.resolve(Boolean(allowed))
    this.approvals.delete(approvalId)
  }

  /** Event tool terakhir per panggilan, untuk dicatat di riwayat aksi. */
  private readonly lastTool = new Map<string, Extract<AiEvent, { type: 'tool' }>>()

  private emit(event: AiEvent): void {
    // Query SQL yang hanya membaca tidak mengubah apa pun, jadi tidak dicatat di riwayat aksi.
    const readSql = event.type === 'tool' && event.summary.startsWith('Baca SQL')
    if (event.type === 'tool' && LOGGED_TOOLS.has(event.name) && !readSql)
      this.lastTool.set(event.callId, event)
    this.deps.events.emit(IpcChannels.ai.event, event)
  }

  private async headers(): Promise<Record<string, string>> {
    const key = await this.deps.settings.getAiKey()
    return {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {})
    }
  }

  /** Catatan memori untuk server yang di-@mention di pesan pengguna terakhir. */
  private async mentionedMemory(messages: AiMessage[]): Promise<string> {
    const text = messages.findLast((m) => m.role === 'user')?.content ?? ''
    if (!text.includes('@')) return ''
    const hosts = await this.deps.inventory.listHosts().catch(() => [])
    const blocks: string[] = []
    for (const h of hosts) {
      const token = /^[\w-]+(?:\.[\w-]+)*$/.test(h.name) ? h.name : `[${h.name}]`
      if (!text.toLowerCase().includes(`@${token.toLowerCase()}`)) continue
      const block = await this.deps.memory.hostBlock(h.name)
      if (block) blocks.push(block)
    }
    return blocks.length ? `\n\n${blocks.join('\n\n')}` : ''
  }

  /** Minta satu jawaban (streaming) dan rakit teks serta tool call-nya. */
  private async complete(
    chatId: string,
    ai: AiSettings,
    messages: AiMessage[],
    context: string,
    signal: AbortSignal
  ): Promise<AiMessage> {
    const skills = await this.deps.skills.list().catch(() => [])
    const index = skills.length
      ? `\n\nDaftar skill (baca dengan read_skill sebelum bekerja di bidangnya):\n${skills
          .map(
            (s) =>
              `- ${s.name}: ${s.description || s.title}${s.source === 'custom' ? ' (custom)' : ''}`
          )
          .join('\n')}`
      : ''
    // Prompt sistem dibuat tetap supaya cache provider kena di setiap langkah; konteks halaman
    // yang berubah tiap pesan ditempel ke pesan pengguna terakhir.
    const memory = await this.deps.memory.promptBlock().catch(() => '')
    const cloudflare = await this.deps.cloudflare
      .status()
      .then((s) => s.connected)
      .catch(() => false)
    const tools = cloudflare ? TOOLS : TOOLS_NO_CLOUDFLARE
    const system = `${SYSTEM_PROMPT}${cloudflare ? CLOUDFLARE_PROMPT : CLOUDFLARE_OFF}${index}${memory}`
    if (ai.provider !== 'router')
      return this.completeWithCli(
        chatId,
        ai,
        messages,
        `${system}\n${toolInstructions(tools)}`,
        context,
        signal
      )
    const request = async (includeUsage: boolean): Promise<Response> => {
      try {
        return await fetch(`${ai.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: await this.headers(),
          signal,
          body: JSON.stringify({
            model: ai.model,
            stream: true,
            ...(includeUsage ? { stream_options: { include_usage: true } } : {}),
            messages: [
              { role: 'system', content: system },
              ...withImageParts(withPageContext(messages, context))
            ],
            tools
          })
        })
      } catch (error) {
        if (signal.aborted) throw error
        throw new Error(
          t('Tidak bisa menghubungi AI di {url}: {error}. Pastikan 9router berjalan.', {
            url: ai.baseUrl,
            error: toMessage(error)
          }),
          { cause: error }
        )
      }
    }
    let res = await request(true)
    // Sebagian server tidak mengenal stream_options; ulangi tanpa laporan token.
    if (res.status === 400 || res.status === 422) {
      const text = await res.text().catch(() => '')
      if (/stream_options|include_usage/i.test(text)) res = await request(false)
      else
        throw new Error(
          t('AI menolak permintaan ({status}): {detail}', {
            status: res.status,
            detail: text.slice(0, 300)
          })
        )
    }
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '')
      throw new Error(
        t('AI menolak permintaan ({status}): {detail}', {
          status: res.status,
          detail: text.slice(0, 300)
        })
      )
    }

    let content = ''
    let usage: StreamChunk['usage']
    const calls: AiToolCall[] = []
    const decoder = new TextDecoder()
    const reader = res.body.getReader()
    let buffer = ''

    const handle = (line: string): void => {
      if (!line.startsWith('data:')) return
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') return
      let chunk: StreamChunk
      try {
        chunk = JSON.parse(data) as StreamChunk
      } catch {
        return
      }
      if (chunk.error) throw new Error(`AI: ${chunk.error.message ?? t('kesalahan tidak dikenal')}`)
      if (chunk.usage) usage = chunk.usage
      const delta = chunk.choices?.[0]?.delta
      if (!delta) return
      if (delta.content) {
        content += delta.content
        this.emit({ chatId, type: 'delta', text: delta.content })
      }
      for (const part of delta.tool_calls ?? []) {
        const call = (calls[part.index] ??= {
          id: '',
          type: 'function',
          function: { name: '', arguments: '' }
        })
        if (part.id) call.id = part.id
        if (part.function?.name) call.function.name += part.function.name
        if (part.function?.arguments) call.function.arguments += part.function.arguments
      }
    }

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) handle(line.trim())
    }
    if (buffer.trim()) handle(buffer.trim())
    if (usage) {
      this.emit({
        chatId,
        type: 'usage',
        usage: {
          provider: 'router',
          model: ai.model,
          inputTokens: usage.prompt_tokens ?? 0,
          outputTokens: usage.completion_tokens ?? 0,
          cachedTokens: usage.prompt_tokens_details?.cached_tokens ?? 0
        }
      })
    }

    const toolCalls = calls.filter(Boolean).map((c) => ({ ...c, id: c.id || randomUUID() }))
    return {
      role: 'assistant',
      content: content || null,
      ...(toolCalls.length ? { tool_calls: toolCalls } : {})
    }
  }

  /**
   * Claude Code / Codex: percakapan dikirim sebagai teks, tool dipanggil lewat blok
   * `<tool_call>`, lalu dirakit kembali ke format pesan yang sama dengan provider API.
   */
  private async completeWithCli(
    chatId: string,
    ai: AiSettings,
    messages: AiMessage[],
    system: string,
    context: string,
    signal: AbortSignal,
    fresh = false
  ): Promise<AiMessage> {
    const stream = new ToolCallStream()
    const show = (text: string): void => {
      if (text) this.emit({ chatId, type: 'delta', text })
    }
    // Claude Code: lanjutkan sesi yang sama bila riwayat masih cocok, jadi yang dikirim hanya
    // pesan baru (hasil tool atau pesan pengguna) dan sisanya dibaca dari cache.
    const claude = ai.provider === 'claude'
    const prev = claude && !fresh ? this.sessions.get(chatId) : undefined
    const resume =
      prev &&
      messages.length > prev.covered &&
      prev.contextTokens < COMPACT_AT_TOKENS &&
      signature(messages.slice(0, prev.covered)) === prev.signature
        ? prev
        : undefined
    const from = resume?.covered ?? 0
    const session = claude
      ? { id: resume?.id ?? randomUUID(), resume: Boolean(resume), costSoFar: resume?.costUsd ?? 0 }
      : undefined
    let sessionCost = session?.costSoFar ?? 0
    this.sessions.delete(chatId)
    // Catatan memori atau skill baru di tengah sesi sudah diketahui AI dari percakapan itu sendiri.
    const sessionSystem = resume?.system ?? system

    const { byMessage, sent } = numberImages(messages)
    // Gambar lama sudah ada di sesi; yang dikirim hanya lampiran pesan baru.
    const fromImage = byMessage.slice(0, from).flat().length
    let contextTokens = 0
    const input = {
      system: sessionSystem,
      prompt: renderTranscript(messages, {
        imageNumbers: byMessage.map((refs) => refs.map((r) => r.n)),
        from,
        context,
        compact: !resume
      }),
      images: sent.filter((r) => r.n > fromImage),
      signal,
      onText: (text: string) => show(stream.push(text)),
      onSessionCost: (cost: number) => (sessionCost = cost),
      onUsage: (usage: Omit<AiUsage, 'provider'>) => {
        contextTokens = usage.inputTokens + usage.outputTokens
        this.emit({ chatId, type: 'usage', usage: { ...usage, provider: ai.provider } })
      }
    }
    try {
      if (claude) await completeWithClaude({ ...input, model: ai.claudeModel, session })
      else {
        // Model Codex kosong (pengaturan lama): pakai model teratas yang ditawarkan Codex sendiri.
        const model = ai.codexModel || (await codexModels())[0]?.value || ''
        await completeWithCodex({ ...input, model })
      }
    } catch (error) {
      // Sesi hilang (misalnya dibersihkan): ulangi sekali dengan sesi baru dan transkrip penuh.
      if (error instanceof SessionLostError && !stream.result().content)
        return this.completeWithCli(chatId, ai, messages, system, context, signal, true)
      throw error
    }
    show(stream.flush())
    const reply = stream.result()
    if (session) {
      const all = [...messages, reply]
      this.sessions.set(chatId, {
        id: session.id,
        covered: all.length,
        signature: signature(all),
        system: sessionSystem,
        contextTokens,
        costUsd: sessionCost
      })
    }
    return reply
  }

  /** Jalankan tool lalu catat aksi yang mengubah sesuatu ke riwayat. */
  private async runTool(chatId: string, call: AiToolCall, signal: AbortSignal): Promise<string> {
    const output = await this.executeTool(chatId, call, signal)
    const event = this.lastTool.get(call.id)
    this.lastTool.delete(call.id)
    // Perintah yang hanya membaca tidak mengubah apa pun, jadi tidak perlu masuk riwayat.
    if (event && call.function.name === 'run_command' && isReadOnlyCommand(commandOf(call)))
      return output
    if (event) await this.logAction(chatId, call, event, output).catch(() => undefined)
    return output
  }

  private async logAction(
    chatId: string,
    call: AiToolCall,
    event: Extract<AiEvent, { type: 'tool' }>,
    output: string
  ): Promise<void> {
    let args: Record<string, unknown> = {}
    try {
      args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
    } catch {
      // argumen rusak sudah ditolak executeTool
    }
    let file: { path?: string; backup?: string } = {}
    if (call.function.name === 'write_file') {
      try {
        const parsed = JSON.parse(output) as { path?: unknown; backup?: unknown }
        file = {
          path: typeof parsed.path === 'string' ? parsed.path : undefined,
          backup: typeof parsed.backup === 'string' ? parsed.backup : undefined
        }
      } catch {
        // gagal menulis: tidak ada backup
      }
    }
    await this.deps.actions.record({
      chatId,
      tool: call.function.name,
      targets: actionTargets(args),
      summary: event.summary,
      status: event.status === 'running' ? 'error' : event.status,
      ...(event.runId ? { runId: event.runId } : {}),
      ...file
    })
  }

  private async executeTool(
    chatId: string,
    call: AiToolCall,
    signal: AbortSignal
  ): Promise<string> {
    let args: Record<string, unknown>
    try {
      args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
    } catch {
      return 'Argumen tool bukan JSON yang valid.'
    }
    const name = call.function.name
    const base = { chatId, type: 'tool' as const, callId: call.id, name }

    try {
      if (
        name === 'copy_files' ||
        name === 'write_file' ||
        name === 'upload_local_file' ||
        name === 'sql_query'
      ) {
        return await runServerTool(name, args, {
          inventory: this.deps.inventory,
          connector: this.deps.connector,
          privateDirs: this.deps.privateDirs,
          signal,
          approve: (request) => this.askApproval(chatId, signal, request),
          progress: (summary, status) => this.emit({ ...base, summary, status })
        })
      }
      if (name.startsWith('cloudflare_')) {
        let summary = name
        return await runCloudflareTool(name, args, {
          cf: this.deps.cloudflare,
          approve: (request) => this.askApproval(chatId, signal, { ...request, asRoot: false }),
          progress: (text, status, runId) => {
            summary = text
            this.emit({ ...base, summary: text, status, ...(runId ? { runId } : {}) })
          },
          waitRun: async (run) => {
            const done = await this.deps.runs.waitFor(run.id)
            this.emit({
              ...base,
              summary,
              status: done.status === 'success' ? 'done' : 'error',
              runId: run.id
            })
            return JSON.stringify({
              status: done.status,
              hosts: done.hosts?.map((h) => ({ host: h.host, problem: h.problem?.message })),
              output: clipOutput(await this.deps.runs.log(run.id))
            })
          }
        })
      }
      if (KNOWLEDGE_TOOLS.has(name)) {
        return await runKnowledgeTool(name, args, {
          memory: this.deps.memory,
          skills: this.deps.skills,
          hostExists: async (host) =>
            (await this.deps.inventory.listHosts()).some((h) => h.name === host),
          report: (summary, ok = true) =>
            this.emit({ ...base, summary, status: ok ? 'done' : 'error' })
        })
      }
      switch (name) {
        case 'list_hosts': {
          this.emit({ ...base, summary: t('Melihat daftar server'), status: 'running' })
          const [hosts, groups] = await Promise.all([
            this.deps.inventory.listHosts(),
            this.deps.inventory.listGroups()
          ])
          this.emit({ ...base, summary: t('Melihat daftar server'), status: 'done' })
          return JSON.stringify(
            hosts.map((h) => ({
              name: h.name,
              address: h.address,
              port: h.port,
              user: h.user || 'root',
              groups: groups.filter((g) => h.groupIds.includes(g.id)).map((g) => g.name),
              root_method: h.becomeMethod ?? 'sudo',
              active: !h.disabled,
              notes: h.notes || undefined
            }))
          )
        }
        case 'host_status': {
          const hostName = String(args.host ?? '')
          const summary = t('Mengecek kondisi {host}', { host: hostName })
          this.emit({ ...base, summary, status: 'running' })
          const host = (await this.deps.inventory.listHosts()).find((h) => h.name === hostName)
          if (!host) {
            this.emit({ ...base, summary, status: 'error' })
            return `Host "${hostName}" tidak ada di inventory.`
          }
          const [metrics] = await this.deps.monitoring.snapshot([host.id])
          this.emit({ ...base, summary, status: 'done' })
          return JSON.stringify(metrics ? summarizeMetrics(metrics) : { status: 'unknown' })
        }
        case 'recent_runs': {
          this.emit({ ...base, summary: t('Melihat riwayat run'), status: 'running' })
          const limit = Math.min(30, Math.max(1, Number(args.limit) || 10))
          const runs = (await this.deps.runs.list()).slice(0, limit)
          this.emit({ ...base, summary: t('Melihat riwayat run'), status: 'done' })
          return JSON.stringify(
            runs.map((r) => ({
              id: r.id,
              name: r.label ?? r.playbook,
              status: r.status,
              target: r.limit || 'semua',
              started: r.startedAt,
              error: r.error,
              failed_hosts: r.hosts
                ?.filter((h) => h.problem)
                .map((h) => ({
                  host: h.host,
                  problem: h.problem?.kind,
                  message: h.problem?.message
                })),
              access: r.access
            }))
          )
        }
        case 'read_run_log': {
          const runId = String(args.run_id ?? '')
          this.emit({ ...base, summary: t('Membaca log run'), status: 'running', runId })
          const log = await this.deps.runs.log(runId)
          this.emit({ ...base, summary: t('Membaca log run'), status: 'done', runId })
          return log ? clipOutput(log) : 'Log run tidak ditemukan.'
        }
        case 'list_packages': {
          this.emit({ ...base, summary: t('Melihat katalog paket'), status: 'done' })
          return JSON.stringify(
            recipeCatalog().map((r) => ({
              id: r.id,
              label: r.label,
              category: r.category,
              description: r.description,
              options: r.options.map((o) => ({
                key: o.key,
                type: o.type,
                default: o.default,
                ...(o.choices ? { choices: o.choices.map((c) => c.value) } : {}),
                ...(o.hint ? { hint: o.hint } : {})
              }))
            }))
          )
        }
        case 'list_workflows': {
          this.emit({ ...base, summary: t('Melihat daftar workflow'), status: 'done' })
          return JSON.stringify(await this.deps.workflows.list())
        }
        case 'get_workflow': {
          const workflow = await this.deps.workflows.get(String(args.workflow_id ?? ''))
          this.emit({
            ...base,
            summary: t('Membaca workflow {name}', { name: workflow.name }),
            status: 'done',
            workflowId: workflow.id
          })
          return JSON.stringify({
            id: workflow.id,
            name: workflow.name,
            description: workflow.description,
            flows: describeWorkflow(workflow).map((plan) => ({
              // Kosong = dipilih saat dijalankan. Dikirim apa adanya supaya tidak berubah saat disimpan lagi.
              target: plan.target,
              steps: plan.steps.map((s) => ({ package: s.recipeId, options: s.options }))
            }))
          })
        }
        case 'list_playbooks': {
          this.emit({ ...base, summary: t('Melihat daftar playbook'), status: 'done' })
          return JSON.stringify(await this.deps.playbooks.list())
        }
        case 'read_playbook': {
          const file = await this.deps.playbooks.read(String(args.name ?? '').trim())
          this.emit({
            ...base,
            summary: t('Membaca playbook {name}', { name: file.name }),
            status: 'done',
            playbook: file.name
          })
          // Rahasia yang tertulis langsung tidak ikut dikirim ke provider AI.
          const content = redactHardcodedSecrets(file.content)
          return content.length > MAX_PLAYBOOK_READ
            ? `${content.slice(0, MAX_PLAYBOOK_READ)}\n...(dipotong)`
            : content
        }
        case 'list_environments': {
          this.emit({ ...base, summary: t('Melihat daftar environment'), status: 'done' })
          const envs = await this.deps.environments.list()
          return JSON.stringify(
            envs.map((env) => ({
              name: env.name,
              variables: env.variables.map((v) =>
                v.secret
                  ? { name: v.name, secret: true, filled: v.hasValue }
                  : { name: v.name, value: v.value }
              )
            }))
          )
        }
        case 'save_playbook':
          return await this.savePlaybook(chatId, base, args, signal)
        case 'run_playbook':
          return await this.runPlaybook(chatId, call, args, signal)
        case 'save_workflow':
          return await this.saveWorkflow(base, args)
        case 'run_workflow':
          return await this.runWorkflow(chatId, call, args, signal)
        case 'run_command':
          return await this.runCommand(chatId, call, args, signal)
        case 'server_facts':
          return await this.serverFacts(base, args)
        case 'read_file':
          return await this.readFile(base, args)
        case 'list_local_files': {
          const where = String(args.path ?? '').trim()
          const summary = where
            ? t('Melihat {path} di komputer ini', { path: where })
            : t('Melihat daftar drive di komputer ini')
          this.emit({ ...base, summary, status: 'running' })
          const result = await listLocalFiles(args, this.deps.privateDirs ?? [])
          this.emit({ ...base, summary, status: result.startsWith('{') ? 'done' : 'error' })
          return result
        }
        case 'check_url': {
          const url = String(args.url ?? '').trim()
          const summary = t('Mengecek {url}', { url })
          this.emit({ ...base, summary, status: 'running' })
          const result = await checkUrl(url)
          this.emit({ ...base, summary, status: 'error' in result ? 'error' : 'done' })
          return JSON.stringify(result)
        }
        case 'create_document': {
          const format = args.format === 'pdf' ? 'pdf' : 'md'
          const title = String(args.title ?? '').trim() || t('Dokumen')
          const summary = t('Membuat {name}', { name: `${format.toUpperCase()} ${title}` })
          this.emit({ ...base, summary, status: 'running' })
          const document = await this.deps.documents.create({
            title,
            format,
            content: String(args.content ?? ''),
            filename: typeof args.filename === 'string' ? args.filename : undefined
          })
          this.emit({
            ...base,
            summary: t('Membuat {name}', { name: document.name }),
            status: 'done',
            document
          })
          return JSON.stringify({
            file: document.name,
            size: document.size,
            note: 'Kartu file sudah tampil di chat dengan tombol WhatsApp, Telegram, Buka, dan Simpan. Cukup beri tahu pengguna singkat; jangan ulang isi dokumen.'
          })
        }
        case 'update_plan': {
          const items = planItems(args.items)
          if (!items.length) return 'Rencana kosong.'
          this.emit({ chatId, type: 'plan', items })
          return 'Rencana ditampilkan.'
        }
        default:
          return `Tool "${name}" tidak dikenal.`
      }
    } catch (error) {
      this.emit({ ...base, summary: name, status: 'error' })
      return `Gagal: ${toMessage(error)}`
    }
  }

  private async runCommand(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const command = String(args.command ?? '').trim()
    const target = String(args.target ?? '').trim()
    const asRoot = Boolean(args.as_root)
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_command' }
    const summary = `${command.split('\n')[0]} · ${target || t('semua server')}${asRoot ? ' · root' : ''}`
    if (!command) return 'Perintah kosong.'

    // Perintah yang hanya membaca langsung jalan; sisanya menunggu persetujuan.
    const allowed =
      isReadOnlyCommand(command) ||
      (await this.askApproval(chatId, signal, {
        title: t('AI ingin menjalankan perintah di'),
        command,
        target: target || t('semua server'),
        asRoot,
        reason: t(dangerReason(command) ?? '')
      }))
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied' })
      return 'Pengguna MENOLAK perintah ini. Jangan jalankan ulang; tanyakan atau tawarkan alternatif.'
    }

    this.emit({ ...base, summary, status: 'running' })
    const run = await this.deps.commands.run({ command, limit: target, become: asRoot })
    this.emit({ ...base, summary, status: 'running', runId: run.id })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id
    })
    const log = await this.deps.runs.log(run.id)
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(log)
    })
  }

  /** Periksa YAML playbook, lalu simpan. Mengganti file yang ada menunggu persetujuan. */
  private async savePlaybook(
    chatId: string,
    base: { chatId: string; type: 'tool'; callId: string; name: string },
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    let name = String(args.name ?? '').trim()
    if (name && !/\.ya?ml$/i.test(name)) name = `${name}.yml`
    const content = String(args.content ?? '')
      .replace(/\r\n/g, '\n')
      .trimEnd()
    const summary = t('Menyimpan playbook {name}', { name })
    const fail = (message: string): string => {
      this.emit({ ...base, summary, status: 'error' })
      return message
    }
    if (!PLAYBOOK_FILENAME.test(name))
      return fail(
        'Nama file tidak valid: akhiri .yml dan pakai huruf, angka, titik, garis bawah, atau tanda hubung.'
      )
    const problem = playbookProblem(content)
    if (problem) return fail(`Playbook belum disimpan: ${problem} Perbaiki lalu panggil lagi.`)
    const hardcoded = findHardcodedSecrets(content)
    if (hardcoded.length) {
      return fail(
        `Playbook belum disimpan: ada nilai rahasia yang ditulis langsung (${hardcoded
          .map((s) => `baris ${s.line} ${s.key}`)
          .join(
            ', '
          )}). Ganti dengan "{{ nama_variabel }}", simpan lagi, lalu minta pengguna mengisi nilainya sebagai Rahasia di Environment.`
      )
    }

    const exists = (await this.deps.playbooks.list()).some((p) => p.name === name)
    if (exists) {
      const previous = (await this.deps.playbooks.read(name)).content
      if (previous.trimEnd() === content) {
        this.emit({
          ...base,
          summary: t('Playbook {name} tidak berubah', { name }),
          status: 'done',
          playbook: name
        })
        return JSON.stringify({ name, saved: true, unchanged: true })
      }
      const allowed = await this.askApproval(chatId, signal, {
        title: t('AI ingin mengganti isi playbook'),
        command: content,
        target: name,
        asRoot: false,
        reason: ''
      })
      if (!allowed) {
        this.emit({ ...base, summary, status: 'denied', playbook: name })
        return 'Pengguna MENOLAK mengganti playbook ini. Tawarkan menyimpan dengan nama lain.'
      }
    }

    this.emit({ ...base, summary, status: 'running' })
    await this.deps.playbooks.save({ name, content: `${content}\n` }, exists ? name : undefined)
    this.emit({
      ...base,
      summary: exists
        ? t('Playbook {name} diperbarui', { name })
        : t('Playbook {name} dibuat', { name }),
      status: 'done',
      playbook: name
    })
    return JSON.stringify({ name, saved: true, replaced: exists })
  }

  private async runPlaybook(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const name = String(args.name ?? '').trim()
    const target = String(args.target ?? '').trim()
    const checkMode = Boolean(args.check_mode)
    const envName = String(args.environment ?? '').trim()
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_playbook' }
    const environment = envName ? await this.deps.environments.find(envName) : null
    if (envName && !environment) {
      return `Environment "${envName}" tidak ada. Panggil list_environments untuk melihat nama yang benar.`
    }
    const summary = `Playbook ${name}${target ? ` · ${target}` : ''}${checkMode ? ' (check mode)' : ''}`
    const file = await this.deps.playbooks.read(name)

    const allowed = await this.askApproval(chatId, signal, {
      title: checkMode
        ? t('AI ingin mensimulasikan playbook di')
        : t('AI ingin menjalankan playbook di'),
      command: `# ${file.name}${checkMode ? ` ${t('(check mode, tidak mengubah server)')}` : ''}${environment ? `\n# environment: ${environment.name}` : ''}\n${file.content}`,
      target: target || t('host sesuai playbook'),
      asRoot: /become:\s*(true|yes)/i.test(file.content),
      reason: ''
    })
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied', playbook: name })
      return 'Pengguna MENOLAK menjalankan playbook ini. Jangan jalankan ulang tanpa diminta.'
    }

    this.emit({ ...base, summary, status: 'running', playbook: name })
    const run = await this.deps.runs.start({
      playbook: name,
      limit: target,
      checkMode,
      verbosity: 0,
      extraVars: '',
      environment: environment?.id
    })
    this.emit({ ...base, summary, status: 'running', runId: run.id, playbook: name })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id,
      playbook: name
    })
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(await this.deps.runs.log(run.id))
    })
  }

  /** Bangun graf dari alur yang diminta model, validasi, lalu simpan. */
  private async saveWorkflow(
    base: { chatId: string; type: 'tool'; callId: string; name: string },
    args: Record<string, unknown>
  ): Promise<string> {
    const name = String(args.name ?? '').trim()
    const summary = t('Menyusun workflow {name}', { name })
    this.emit({ ...base, summary, status: 'running' })

    const catalog = new Map(recipeCatalog().map((r) => [r.id, r]))
    const flows = Array.isArray(args.flows) ? (args.flows as Record<string, unknown>[]) : []
    if (!name || flows.length === 0) {
      this.emit({ ...base, summary, status: 'error' })
      return 'Nama dan minimal satu alur (flows) wajib diisi.'
    }

    const plans: WorkflowPlan[] = []
    for (const flow of flows) {
      const steps = Array.isArray(flow.steps) ? (flow.steps as Record<string, unknown>[]) : []
      const plan: WorkflowPlan = { target: String(flow.target ?? '').trim(), steps: [] }
      for (const step of steps) {
        const recipe = catalog.get(String(step.package ?? ''))
        if (!recipe) {
          this.emit({ ...base, summary, status: 'error' })
          return `Paket "${String(step.package)}" tidak ada. Panggil list_packages untuk melihat id yang benar.`
        }
        const given = (step.options ?? {}) as Record<string, unknown>
        const options: Record<string, RecipeOptionValue> = {}
        for (const option of recipe.options) {
          const value = given[option.key]
          if (value === undefined || value === null) options[option.key] = option.default
          else if (option.type === 'boolean')
            options[option.key] = value === true || value === 'true'
          else options[option.key] = Array.isArray(value) ? value.join(', ') : String(value)
        }
        plan.steps.push({ recipeId: recipe.id, label: recipe.label, options })
      }
      if (plan.steps.length === 0) {
        this.emit({ ...base, summary, status: 'error' })
        return 'Setiap alur butuh minimal satu langkah.'
      }
      plans.push(plan)
    }

    const input: WorkflowInput = {
      id: String(args.workflow_id ?? '').trim() || undefined,
      name,
      description: String(args.description ?? '').trim(),
      ...layoutWorkflow(plans)
    }
    // Validasi seperti saat dijalankan; workflow tetap disimpan supaya pengguna bisa melengkapinya.
    let problem = ''
    try {
      this.deps.workflows.preview(input)
    } catch (error) {
      problem = toMessage(error)
    }
    const saved = await this.deps.workflows.save(input)
    this.emit({
      ...base,
      summary: t('Workflow {name} disimpan', { name: saved.name }),
      status: 'done',
      workflowId: saved.id
    })
    return JSON.stringify({
      workflow_id: saved.id,
      saved: true,
      ready_to_run: !problem,
      ...(problem ? { needs_attention: problem } : {}),
      ...(plans.some((p) => !p.target)
        ? { server: 'belum dipilih; pengguna memilihnya saat menjalankan' }
        : {})
    })
  }

  private async runWorkflow(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const saved = await this.deps.workflows.get(String(args.workflow_id ?? ''))
    const target = String(args.target ?? '').trim()
    // Salinan untuk run ini saja; workflow yang tersimpan tetap menanyakan server.
    const workflow = {
      ...saved,
      nodes: saved.nodes.map((n) =>
        n.data.kind === 'target' && !n.data.limit && target
          ? { ...n, data: withTarget(n.data, target) }
          : n
      )
    }
    const checkMode = Boolean(args.check_mode)
    const plans = describeWorkflow(workflow)
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_workflow' }
    const summary = `Workflow ${workflow.name}${checkMode ? ' (check mode)' : ''}`
    if (plans.some((plan) => !plan.target)) {
      this.emit({ ...base, summary, status: 'error', workflowId: workflow.id })
      return 'Server tujuan workflow ini belum dipilih. Tanyakan ke pengguna server mana yang dituju, lalu panggil run_workflow lagi dengan target terisi (nama host, group, atau "all" bila pengguna memang meminta semua server). Jangan mengubah workflow-nya.'
    }
    this.deps.workflows.preview(workflow)

    const allowed = await this.askApproval(chatId, signal, {
      title: checkMode
        ? t('AI ingin mensimulasikan workflow di')
        : t('AI ingin menjalankan workflow di'),
      command: [
        `Workflow: ${workflow.name}${checkMode ? ` ${t('(check mode, tidak mengubah server)')}` : ''}`,
        ...plans.flatMap((plan) => [
          `${plan.target === ALL_HOSTS ? t('Semua server') : plan.target}:`,
          ...plan.steps.map((step, i) => `  ${i + 1}. ${step.label}`)
        ])
      ].join('\n'),
      target: [
        ...new Set(plans.map((p) => (p.target === ALL_HOSTS ? t('semua server') : p.target)))
      ].join(', '),
      asRoot: true,
      reason: ''
    })
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied', workflowId: workflow.id })
      return 'Pengguna MENOLAK menjalankan workflow ini. Jangan jalankan ulang tanpa diminta.'
    }

    this.emit({ ...base, summary, status: 'running', workflowId: workflow.id })
    const run = await this.deps.workflows.run({ workflow, checkMode })
    this.emit({ ...base, summary, status: 'running', runId: run.id, workflowId: workflow.id })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id,
      workflowId: workflow.id
    })
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(await this.deps.runs.log(run.id))
    })
  }

  /** Jalankan perintah hanya-baca di satu host dan kembalikan output-nya (tanpa kartu izin). */
  private async readOnly(
    hostName: string,
    command: string,
    asRoot = true
  ): Promise<{ ok: boolean; output: string; runId: string }> {
    const host = (await this.deps.inventory.listHosts()).find((h) => h.name === hostName)
    if (!host) throw new Error(`Host "${hostName}" tidak ada di inventory.`)
    if (host.disabled) throw new Error(`Host "${hostName}" sedang dinonaktifkan di Inventory.`)
    const run = await this.deps.commands.run({ command, limit: host.name, become: asRoot })
    const done = await this.deps.runs.waitFor(run.id)
    const log = (await this.deps.runs.log(run.id)) ?? ''
    // Akses root gagal (misalnya sudo butuh password): ulangi sebagai user biasa.
    if (done.status !== 'success' && asRoot && /sudo|become|password is required/i.test(log))
      return this.readOnly(hostName, command, false)
    return {
      ok: done.status === 'success',
      output: clipOutput(log, MAX_TOOL_OUTPUT * 2),
      runId: run.id
    }
  }

  private async serverFacts(base: ToolBase, args: Record<string, unknown>): Promise<string> {
    const host = String(args.host ?? '').trim()
    // Hasil yang masih segar dipakai ulang: tidak perlu SSH lagi dan jauh lebih sedikit token.
    if (!args.refresh) {
      const cached = await this.deps.memory.facts(host)
      if (cached) {
        const hours = Math.max(0, (Date.now() - Date.parse(cached.at)) / 3_600_000)
        const minutes = Math.max(1, Math.round(hours * 60))
        const age = hours < 1 ? `${minutes} menit` : `${Math.round(hours)} jam`
        this.emit({
          ...base,
          summary:
            hours < 1
              ? t('Mengenali server {host} (tersimpan {n} menit lalu)', { host, n: minutes })
              : t('Mengenali server {host} (tersimpan {n} jam lalu)', {
                  host,
                  n: Math.round(hours)
                }),
          status: 'done'
        })
        return `(Hasil tersimpan ${age} lalu. Panggil server_facts dengan refresh=true bila butuh keadaan terbaru.)\n${cached.text}${await this.notesFor(host)}`
      }
    }
    const summary = t('Mengenali server {host}', { host })
    this.emit({ ...base, summary, status: 'running' })
    const result = await this.readOnly(host, SERVER_FACTS)
    this.emit({ ...base, summary, status: result.ok ? 'done' : 'error', runId: result.runId })
    if (result.ok) await this.deps.memory.saveFacts(host, result.output).catch(() => undefined)
    return `${result.output}${await this.notesFor(host)}`
  }

  private async notesFor(host: string): Promise<string> {
    const block = await this.deps.memory.hostBlock(host).catch(() => '')
    return block ? `\n\n${block}` : ''
  }

  private async readFile(base: ToolBase, args: Record<string, unknown>): Promise<string> {
    const host = String(args.host ?? '').trim()
    const path = posix.normalize(String(args.path ?? '').trim())
    const summary = t('Membaca {path} · {host}', { path, host })
    if (!path.startsWith('/') || /[\0\n]/.test(path))
      return 'Path harus absolut, misalnya /var/log/nginx/error.log.'
    const forbidden = forbiddenPath(path)
    if (forbidden) return `File ini tidak dibaca karena ${forbidden}.`
    const lines = Math.min(400, Math.max(1, Number(args.lines) || 150))
    const grep = String(args.grep ?? '').trim()
    const quote = (v: string): string => `'${v.replace(/'/g, `'\\''`)}'`
    const pick = args.from_start ? `head -n ${lines}` : `tail -n ${lines}`
    const read = grep ? `grep -n -i -E -- ${quote(grep)} "$f" | ${pick}` : `${pick} "$f"`
    const command = [
      `f=${quote(path)}`,
      // Symlink ke file rahasia juga ditolak.
      'case "$(readlink -f -- "$f")" in /etc/shadow*|/etc/gshadow*|*/id_rsa|*/id_dsa|*/id_ecdsa|*/id_ed25519|*/ssh_host_*_key|*/private/*|*privkey*.pem|*.key) echo "Tidak dibaca: file berisi rahasia."; exit 0;; esac',
      'if [ -d "$f" ]; then ls -la "$f" | head -n 200; exit 0; fi',
      'if [ ! -e "$f" ]; then echo "Tidak ada: $f"; exit 0; fi',
      'echo "# $(stat -c \'%s byte, diubah %y, milik %U:%G, mode %a\' "$f")"',
      'if ! grep -Iq . "$f" 2>/dev/null && [ -s "$f" ]; then echo "File biner, tidak ditampilkan."; exit 0; fi',
      read
    ].join('\n')
    this.emit({ ...base, summary, status: 'running' })
    const result = await this.readOnly(host, command)
    this.emit({ ...base, summary, status: result.ok ? 'done' : 'error', runId: result.runId })
    return result.output
  }

  /** Tampilkan kartu izin dan tunggu jawaban pengguna. Dibatalkan berarti ditolak. */
  private async askApproval(
    chatId: string,
    signal: AbortSignal,
    request: { title: string; command: string; target: string; asRoot: boolean; reason: string }
  ): Promise<boolean> {
    const approvalId = randomUUID()
    // Mode Otomatis: yang tidak berisiko langsung jalan, kartunya tetap tampil sebagai catatan.
    if (this.chats.get(chatId)?.mode === 'auto' && !request.reason) {
      this.emit({ chatId, type: 'approval', approvalId, ...request, auto: true })
      return true
    }
    const allowed = await new Promise<boolean>((resolve) => {
      this.approvals.set(approvalId, { chatId, resolve })
      signal.addEventListener('abort', () => resolve(false), { once: true })
      this.emit({ chatId, type: 'approval', approvalId, ...request })
    })
    this.approvals.delete(approvalId)
    return allowed
  }
}
