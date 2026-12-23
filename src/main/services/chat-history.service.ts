import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AiChatRecord, AiChatSummary } from '@shared/types'
import { JsonStore } from '../storage/json-store'
import { t } from '../app/locale'

interface HistoryIndex {
  chats: AiChatSummary[]
}

/** Percakapan terlama dibuang bila riwayat melebihi ini. */
const MAX_CHATS = 100
/** Batas ukuran satu percakapan (gambar ikut tersimpan). */
const MAX_BYTES = 25 * 1024 * 1024
const ID = /^[0-9a-f-]{36}$/i

/**
 * Riwayat percakapan asisten AI di komputer ini: satu file per percakapan (bisa besar karena
 * gambar) plus indeks kecil untuk daftar.
 */
export class ChatHistoryService {
  private readonly index: JsonStore<HistoryIndex>

  constructor(private readonly dir: string) {
    this.index = new JsonStore<HistoryIndex>(join(dir, 'index.json'), () => ({ chats: [] }))
  }

  async list(): Promise<AiChatSummary[]> {
    const { chats } = await this.index.read()
    return [...chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async get(id: string): Promise<AiChatRecord | null> {
    if (!ID.test(id)) return null
    try {
      return JSON.parse(await readFile(this.file(id), 'utf8')) as AiChatRecord
    } catch {
      return null
    }
  }

  async save(record: AiChatRecord): Promise<void> {
    if (!ID.test(record.id)) throw new Error(t('ID percakapan tidak valid.'))
    const body = JSON.stringify(record)
    if (body.length > MAX_BYTES)
      throw new Error(t('Percakapan terlalu besar untuk disimpan. Mulai percakapan baru.'))
    await mkdir(this.dir, { recursive: true })
    const temp = `${this.file(record.id)}.tmp`
    await writeFile(temp, body, 'utf8')
    await rename(temp, this.file(record.id))
    const summary: AiChatSummary = {
      id: record.id,
      title: String(record.title || 'Percakapan').slice(0, 120),
      updatedAt: record.updatedAt,
      turns: Number(record.turns) || 0
    }
    const removed: string[] = []
    await this.index.update((draft) => {
      const chats = [summary, ...draft.chats.filter((c) => c.id !== record.id)].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      )
      removed.push(...chats.slice(MAX_CHATS).map((c) => c.id))
      draft.chats = chats.slice(0, MAX_CHATS)
    })
    await Promise.all(removed.map((id) => rm(this.file(id), { force: true })))
  }

  async remove(id: string): Promise<void> {
    if (!ID.test(id)) return
    await this.index.update((draft) => {
      draft.chats = draft.chats.filter((c) => c.id !== id)
    })
    await rm(this.file(id), { force: true })
  }

  private file(id: string): string {
    return join(this.dir, `${id}.json`)
  }
}
