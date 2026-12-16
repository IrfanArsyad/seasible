import type { PlaybookFile, PlaybookMeta } from '@shared/types'
import { api } from '../api/client'

class PlaybookStore {
  items = $state<PlaybookMeta[]>([])
  loading = $state(false)
  /** File yang diminta dibuka di halaman Playbooks, misalnya dari chat AI. */
  requested = $state<string | null>(null)
  /** Naik setiap file diubah dari luar editor (oleh AI), dengan nama file-nya. */
  externalChange = $state<{ name: string; n: number }>({ name: '', n: 0 })

  /** Catat bahwa AI membuat atau mengubah file, supaya daftar dan editor ikut diperbarui. */
  async changedOutside(name: string): Promise<void> {
    await this.load().catch(() => undefined)
    this.externalChange = { name, n: this.externalChange.n + 1 }
  }

  async load(): Promise<void> {
    this.loading = true
    try {
      this.items = await api.playbooks.list()
    } finally {
      this.loading = false
    }
  }

  read(name: string): Promise<PlaybookFile> {
    return api.playbooks.read(name)
  }

  async save(file: PlaybookFile, originalName?: string): Promise<PlaybookMeta> {
    const meta = await api.playbooks.save($state.snapshot(file) as PlaybookFile, originalName)
    await this.load()
    return meta
  }

  async remove(name: string): Promise<void> {
    await api.playbooks.remove(name)
    await this.load()
  }

  openFolder(): Promise<void> {
    return api.playbooks.openFolder()
  }
}

export const playbooks = new PlaybookStore()
