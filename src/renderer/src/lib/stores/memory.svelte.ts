import type { AiMemoryNote, AiMemoryNoteInput, AiServerFactsInfo } from '@shared/types'
import { api } from '../api/client'

/** Memori asisten: catatan lintas percakapan dan hasil pengenalan server yang tersimpan. */
class MemoryStore {
  notes = $state<AiMemoryNote[]>([])
  facts = $state<AiServerFactsInfo[]>([])
  loaded = $state(false)

  async load(): Promise<void> {
    const state = await api.ai.memoryList()
    this.notes = state.notes
    this.facts = state.facts
    this.loaded = true
  }

  async save(input: AiMemoryNoteInput): Promise<AiMemoryNote> {
    const saved = await api.ai.memorySave(input)
    await this.load()
    return saved
  }

  async remove(id: string): Promise<void> {
    await api.ai.memoryRemove(id)
    await this.load()
  }

  async forgetFacts(host: string): Promise<void> {
    await api.ai.memoryForgetFacts(host)
    await this.load()
  }
}

export const memory = new MemoryStore()
