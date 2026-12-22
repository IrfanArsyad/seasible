import type { AiModelList } from '@shared/types'
import { api } from '../api/client'

/** Daftar model untuk provider aktif, diambil saat pemilih model dibuka. */
class AiModelsStore {
  list = $state<AiModelList | null>(null)
  loading = $state(false)
  /** Kunci pengaturan (provider + alamat API) yang dipakai untuk daftar di atas. */
  private key = ''

  /** Muat ulang bila provider atau alamat API berubah, atau bila diminta. */
  async load(key: string, force = false): Promise<void> {
    if (this.loading || (!force && key === this.key && this.list)) return
    this.loading = true
    try {
      this.list = await api.ai.models()
      this.key = key
    } catch (error) {
      this.list = null
      this.key = ''
      throw error
    } finally {
      this.loading = false
    }
  }
}

export const aiModels = new AiModelsStore()
