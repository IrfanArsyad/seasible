import { randomUUID } from 'node:crypto'
import type { AiMemoryNote, AiMemoryNoteInput, AiMemoryState } from '@shared/types'
import { redactSecrets } from '../ai/diagnostics'
import { JsonStore } from '../storage/json-store'
import { t } from '../app/locale'

/**
 * Memori asisten: catatan yang berlaku lintas percakapan (lokasi aplikasi, port, cara deploy,
 * aturan pengguna) dan hasil pengenalan server yang disimpan sementara. Tujuannya hemat token:
 * AI tidak perlu memindai ulang atau bertanya hal yang sama di setiap percakapan.
 */

export interface MemoryData {
  notes: AiMemoryNote[]
  /** Hasil server_facts per nama host. */
  facts: Record<string, { text: string; at: string }>
}

export const emptyMemory = (): MemoryData => ({ notes: [], facts: {} })

const MAX_NOTES = 200
const MAX_NOTE_CHARS = 400
/** Batas catatan yang ikut di prompt sistem, supaya memori tidak justru memboroskan token. */
const PROMPT_MAX_CHARS = 6_000
/** Hasil pengenalan server dianggap masih segar selama ini. */
export const FACTS_FRESH_MS = 12 * 60 * 60 * 1000
const MAX_FACTS_CHARS = 12_000

export class MemoryService {
  constructor(private readonly store: JsonStore<MemoryData>) {}

  async list(): Promise<AiMemoryState> {
    const data = await this.store.read()
    return {
      notes: [...data.notes].sort((a, b) => (a.host ?? '').localeCompare(b.host ?? '')),
      facts: Object.entries(data.facts).map(([host, f]) => ({
        host,
        at: f.at,
        summary: osName(f.text)
      }))
    }
  }

  async save(
    input: AiMemoryNoteInput,
    source: AiMemoryNote['source'] = 'user'
  ): Promise<AiMemoryNote> {
    const text = redactSecrets(
      String(input.text ?? '')
        .replace(/\s+/g, ' ')
        .trim()
    ).slice(0, MAX_NOTE_CHARS)
    if (!text) throw new Error(t('Catatan kosong.'))
    const host = input.host ? String(input.host).trim() || null : null
    const now = new Date().toISOString()
    let saved: AiMemoryNote | undefined
    await this.store.update((data) => {
      const existing = input.id ? data.notes.find((n) => n.id === input.id) : undefined
      if (existing) {
        Object.assign(existing, { host, text, updatedAt: now })
        saved = existing
        return
      }
      // Catatan yang sama persis tidak disimpan dua kali.
      const twin = data.notes.find(
        (n) => n.host === host && n.text.toLowerCase() === text.toLowerCase()
      )
      if (twin) {
        saved = twin
        return
      }
      saved = { id: randomUUID().slice(0, 8), host, text, source, createdAt: now, updatedAt: now }
      data.notes.push(saved)
      if (data.notes.length > MAX_NOTES) data.notes.splice(0, data.notes.length - MAX_NOTES)
    })
    return saved!
  }

  async remove(id: string): Promise<boolean> {
    let found = false
    await this.store.update((data) => {
      const before = data.notes.length
      data.notes = data.notes.filter((n) => n.id !== id)
      found = data.notes.length !== before
    })
    return found
  }

  async facts(host: string): Promise<{ text: string; at: string } | null> {
    const entry = (await this.store.read()).facts[host]
    if (!entry || Date.now() - Date.parse(entry.at) > FACTS_FRESH_MS) return null
    return entry
  }

  async saveFacts(host: string, text: string): Promise<void> {
    await this.store.update((data) => {
      data.facts[host] = { text: text.slice(-MAX_FACTS_CHARS), at: new Date().toISOString() }
    })
  }

  async forgetFacts(host: string): Promise<void> {
    await this.store.update((data) => {
      delete data.facts[host]
    })
  }

  /**
   * Blok memori untuk prompt sistem. Bila semua catatan muat, semuanya ikut. Bila tidak, catatan
   * umum tetap ikut dan catatan per server diganti daftar singkat; isinya dibaca saat server itu
   * dipakai (server_facts, @mention, atau tool recall), jadi token tidak habis untuk server lain.
   */
  async promptBlock(): Promise<string> {
    const { notes } = await this.store.read()
    if (!notes.length) return ''
    const header =
      '\n\nMemori (catatan tersimpan dari percakapan sebelumnya; anggap benar kecuali bukti baru membantah):\n'
    const sorted = [...notes].sort((a, b) => (a.host ?? '').localeCompare(b.host ?? ''))
    const all = sorted.map(noteLine)
    if (all.join('\n').length <= PROMPT_MAX_CHARS) return header + all.join('\n')

    const lines = sorted.filter((n) => !n.host).map(noteLine)
    const general = clip(lines, PROMPT_MAX_CHARS / 2)
    const counts = new Map<string, number>()
    for (const n of sorted) if (n.host) counts.set(n.host, (counts.get(n.host) ?? 0) + 1)
    const index = [...counts].map(([host, n]) => `${host} (${n})`).join(', ')
    return `${header}${general.join('\n')}\n- Catatan per server tersedia untuk: ${index}. Isinya ikut otomatis di hasil server_facts dan saat server di-@mention; panggil recall bila perlu lebih awal.`
  }

  /** Catatan untuk satu server, untuk ditempel ke hasil tool atau konteks pesan. */
  async hostBlock(host: string): Promise<string> {
    const notes = (await this.store.read()).notes.filter((n) => n.host === host)
    if (!notes.length) return ''
    return `[Memori untuk ${host}]\n${clip(notes.map(noteLine), PROMPT_MAX_CHARS).join('\n')}`
  }
}

/** Nama OS dari hasil server_facts; baris "os:" bisa berada di dalam output Ansible. */
function osName(text: string): string {
  return /\bos: ([^"\n]+?)(?: \(id=[^)]*\))?"?,?$/m.exec(text)?.[1]?.trim() ?? ''
}

function noteLine(n: AiMemoryNote): string {
  return `- [${n.id}]${n.host ? ` ${n.host}:` : ''} ${n.text}`
}

/** Ambil baris sampai batas karakter, sisanya disebut jumlahnya saja. */
function clip(lines: string[], max: number): string[] {
  const out: string[] = []
  let size = 0
  for (const line of lines) {
    if (size + line.length > max) {
      out.push(`- ...(${lines.length - out.length} catatan lain tidak ditampilkan)`)
      break
    }
    out.push(line)
    size += line.length + 1
  }
  return out
}
