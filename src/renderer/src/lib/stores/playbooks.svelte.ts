import type { PlaybookFile, PlaybookMeta } from '@shared/types'
import { api } from '../api/client'

class PlaybookStore {
  items = $state<PlaybookMeta[]>([])
  loading = $state(false)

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
