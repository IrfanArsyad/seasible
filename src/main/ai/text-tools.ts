import { randomUUID } from 'node:crypto'
import type { AiMessage, AiToolCall } from '@shared/types'

/**
 * Protokol tool berbasis teks untuk provider CLI (Claude Code, Codex) yang tidak menerima
 * definisi tool aplikasi. Model diminta menulis blok `<tool_call>{json}</tool_call>`;
 * aplikasi menjalankan tool-nya sendiri lalu mengirim hasilnya pada giliran berikutnya.
 */

const OPEN = '<tool_call>'
const CLOSE = '</tool_call>'

export interface ToolSpec {
  type: 'function'
  function: { name: string; description: string; parameters: unknown }
}

/** Petunjuk cara memanggil tool, ditambahkan ke system prompt. */
export function toolInstructions(tools: readonly ToolSpec[]): string {
  const list = tools
    .map(
      (t) =>
        `- ${t.function.name}: ${t.function.description}\n  parameter (JSON Schema): ${JSON.stringify(t.function.parameters)}`
    )
    .join('\n')
  return `
Tools Seasible:
Kamu tidak punya akses langsung ke komputer atau server. Satu-satunya cara melihat data atau menjalankan sesuatu adalah memanggil tools Seasible di bawah ini.
Untuk memanggil tool, tulis satu baris per panggilan persis dengan format:
${OPEN}{"name": "nama_tool", "arguments": {...}}${CLOSE}
Aturan:
- Sebelum blok tool boleh satu kalimat singkat yang ditujukan langsung ke pengguna, misalnya "Saya cek daftar server dulu." Jangan membicarakan pengguna sebagai orang ketiga.
- Boleh beberapa panggilan sekaligus bila tidak saling bergantung. Setelah blok terakhir, BERHENTI menulis dan tunggu hasilnya.
- Hasil tool akan dikirim sebagai blok [Hasil tool ...]. Jangan menulis hasil tool sendiri dan jangan menebak isinya.
- Isi "arguments" harus JSON yang valid sesuai skema.
- Bila tidak perlu tool, langsung jawab pengguna tanpa blok ${OPEN}.
Daftar tools:
${list}`
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text || '{}')
  } catch {
    return {}
  }
}

/** Hasil tool terakhir yang tetap utuh saat transkrip dipadatkan; yang lebih lama dipotong. */
const KEEP_FULL_TOOL_RESULTS = 6
const COMPACT_TOOL_CHARS = 500

export interface TranscriptOptions {
  /** Nomor gambar lampiran tiap pesan (gambarnya dikirim terpisah oleh pemanggil). */
  imageNumbers?: number[][]
  /**
   * Mulai dari pesan ke-`from`: hanya bagian baru untuk sesi CLI yang dilanjutkan. Pesan
   * sebelumnya sudah ada di sesi, jadi tidak dikirim ulang.
   */
  from?: number
  /** Konteks halaman untuk pesan pengguna terakhir (tidak disimpan di riwayat). */
  context?: string
  /** Potong hasil tool lama supaya sesi baru tidak membawa log panjang yang sudah tidak dipakai. */
  compact?: boolean
}

/**
 * Ubah percakapan menjadi teks untuk CLI yang hanya menerima satu prompt per panggilan.
 * Dengan `from`, hanya pesan baru yang dirender (lanjutan sesi yang sama).
 */
export function renderTranscript(messages: AiMessage[], options: TranscriptOptions = {}): string {
  const from = options.from ?? 0
  const names = new Map<string, string>()
  for (const message of messages)
    for (const call of message.tool_calls ?? []) names.set(call.id, call.function.name)
  const lastUser = messages.findLastIndex((m) => m.role === 'user')
  const toolIndexes = messages.flatMap((m, i) => (m.role === 'tool' ? [i] : []))
  const keepFrom = toolIndexes.at(-KEEP_FULL_TOOL_RESULTS) ?? 0
  const parts: string[] = []
  for (const [index, message] of messages.entries()) {
    if (index < from) continue
    if (message.role === 'user') {
      const numbers = options.imageNumbers?.[index] ?? []
      const attached = numbers.length
        ? `\n[Melampirkan ${numbers.map((n) => `gambar #${n}`).join(', ')}]`
        : ''
      const page =
        index === lastUser && options.context
          ? `\n\n[Halaman yang sedang dibuka pengguna (prioritas utama)]\n${options.context}`
          : ''
      parts.push(`[Pengguna]\n${message.content ?? ''}${attached}${page}`)
    } else if (message.role === 'assistant') {
      const calls = (message.tool_calls ?? []).map((call) => {
        const args = safeJson(call.function.arguments)
        return `${OPEN}${JSON.stringify({ name: call.function.name, arguments: args })}${CLOSE}`
      })
      const text = [message.content ?? '', ...calls].filter(Boolean).join('\n')
      if (text) parts.push(`[Asisten]\n${text}`)
    } else if (message.role === 'tool') {
      const name = names.get(message.tool_call_id ?? '') ?? 'tool'
      let content = message.content ?? ''
      if (options.compact && index < keepFrom && content.length > COMPACT_TOOL_CHARS)
        content = `${content.slice(0, COMPACT_TOOL_CHARS)}\n...(hasil lama dipotong untuk hemat token; panggil tool lagi bila perlu detailnya)`
      parts.push(`[Hasil tool ${name}]\n${content}`)
    }
  }
  const last = messages.at(-1)
  const next =
    last?.role === 'tool'
      ? 'Lanjutkan sebagai Asisten berdasarkan hasil tool di atas.'
      : 'Jawab pesan Pengguna terakhir sebagai Asisten.'
  return from > 0
    ? `${parts.join('\n\n')}\n\n${next}`
    : `Percakapan sejauh ini:\n\n${parts.join('\n\n')}\n\n${next}`
}

/**
 * Saring teks streaming: teks biasa dialirkan ke layar, blok tool call ditahan.
 * Bagian akhir yang mungkin awal dari `<tool_call>` ditahan sampai jelas.
 */
export class ToolCallStream {
  private text = ''
  private shown = 0
  private stopped = false

  /** Tambahkan potongan teks; mengembalikan bagian yang aman ditampilkan. */
  push(chunk: string): string {
    this.text += chunk
    if (this.stopped) return ''
    const start = this.text.indexOf(OPEN)
    let until: number
    if (start >= 0) {
      until = start
      this.stopped = true
    } else {
      until = this.text.length - partialTagLength(this.text)
    }
    const out = this.text.slice(this.shown, until)
    this.shown = Math.max(this.shown, until)
    return out
  }

  /** Teks yang tertahan di akhir (bukan tool call) setelah stream selesai. */
  flush(): string {
    if (this.stopped) return ''
    const out = this.text.slice(this.shown)
    this.shown = this.text.length
    return out
  }

  /** Hasil akhir: teks jawaban dan tool call yang diminta. */
  result(): AiMessage {
    return parseToolCalls(this.text)
  }
}

function partialTagLength(text: string): number {
  for (let n = Math.min(OPEN.length - 1, text.length); n > 0; n--) {
    if (OPEN.startsWith(text.slice(-n))) return n
  }
  return 0
}

/** Pisahkan teks jawaban dari blok tool call. */
export function parseToolCalls(raw: string): AiMessage {
  const start = raw.indexOf(OPEN)
  const content = (start >= 0 ? raw.slice(0, start) : raw).trim()
  const calls: AiToolCall[] = []
  let rest = start >= 0 ? raw.slice(start) : ''
  while (rest.startsWith(OPEN)) {
    const end = rest.indexOf(CLOSE)
    const body = (end >= 0 ? rest.slice(OPEN.length, end) : rest.slice(OPEN.length)).trim()
    const call = toCall(body)
    if (call) calls.push(call)
    if (end < 0) break
    rest = rest.slice(end + CLOSE.length).trimStart()
    const next = rest.indexOf(OPEN)
    if (next < 0) break
    rest = rest.slice(next)
  }
  return {
    role: 'assistant',
    content: content || null,
    ...(calls.length ? { tool_calls: calls } : {})
  }
}

function toCall(body: string): AiToolCall | null {
  const json = body
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  try {
    const parsed = JSON.parse(json) as { name?: unknown; arguments?: unknown }
    if (typeof parsed.name !== 'string' || !parsed.name) return null
    const args = parsed.arguments && typeof parsed.arguments === 'object' ? parsed.arguments : {}
    return {
      id: randomUUID(),
      type: 'function',
      function: { name: parsed.name, arguments: JSON.stringify(args) }
    }
  } catch {
    // Tool call rusak tetap diteruskan supaya model mendapat pesan kesalahan dan memperbaikinya.
    const name = /"name"\s*:\s*"([\w-]+)"/.exec(json)?.[1]
    return name
      ? { id: randomUUID(), type: 'function', function: { name, arguments: '{bukan json' } }
      : null
  }
}
