import type { Unsubscribe } from '@shared/ipc'
import type { UpdateStatus } from '@shared/types'
import { api } from '../api/client'
import { toast } from './toast.svelte'

/** Status update aplikasi dari GitHub Releases. */
class UpdateStore {
  status = $state.raw<UpdateStatus | null>(null)
  checking = $state(false)

  /** Dengarkan status dari main process. Panggil sekali di root aplikasi. */
  connect(): Unsubscribe {
    void api.app.updateStatus().then((status) => (this.status = status))
    return api.app.onUpdate((status) => {
      const before = this.status?.state
      this.status = status
      if (status.state === 'ready' && before !== 'ready') {
        toast.success(
          `Update Seasible ${status.version} siap`,
          'Klik "Restart & update" di sidebar.'
        )
      }
    })
  }

  /** Cek manual; hasil "sudah terbaru" atau error diberi tahu lewat toast. */
  async check(): Promise<void> {
    this.checking = true
    try {
      const status = await api.app.checkUpdate()
      this.status = status
      if (status.state === 'unsupported') toast.info('Update otomatis hanya untuk versi terpasang.')
      else if (status.state === 'latest') toast.success(`Seasible ${status.current} sudah terbaru.`)
      else if (status.state === 'error') toast.error('Gagal mengecek update', status.error)
    } finally {
      this.checking = false
    }
  }

  install(): Promise<void> {
    return api.app.installUpdate()
  }
}

export const updates = new UpdateStore()
